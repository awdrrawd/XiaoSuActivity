import { conDebug, hookFunction } from "utils";
import EnglishStrings from "../translation/EN.json";

const BundledEnglishStrings = EnglishStrings as unknown as IString;

class HttpError extends Error {
    public constructor(public readonly status: number, message: string) {
        super(message);
        this.name = "HttpError";
    }
}

export class Localization {
    private static readonly LINK: string = DEBUG ? 'https://awdrrawd.github.io/XiaoSuActivity/dev/' : 'https://awdrrawd.github.io/XiaoSuActivity/main/'
    private static readonly SUPPORTED_LANGUAGES = new Set(["TW", "CN", "EN", "DE", "FR", "RU", "UA"]);
    public static STRINGS: IString = EnglishStrings as unknown as IString;
    private static initialized = false;
    private static loadPromise: Promise<void> | null = null;
    private static requestId = 0;

    public static init(): Promise<void> {
        if (this.initialized) return this.loadPromise ?? Promise.resolve();
        this.initialized = true;
        conDebug("本地化模块初始化.");
        hookFunction("TranslationSwitchLanguage", 0, (args, next) => {
            const result = next(args);
            void Localization.getLangJson().catch(error => console.warn("Translation refresh failed:", error));
            return result;
        })

        this.loadPromise = this.getLangJson();
        return this.loadPromise;
    }

    private static controller: AbortController | null = null;
    private static async getLangJson(langCode?: string): Promise<void> {
        const code = (langCode ?? localStorage.getItem("BondageClubLanguage") ?? "EN").toUpperCase();
        const lang = code === "CH" ? "CN" : this.SUPPORTED_LANGUAGES.has(code) ? code : "EN";
        const requestId = ++this.requestId;
        this.controller?.abort();
        const controller = this.controller = new AbortController();
        // Always provide usable strings immediately, including after a language switch.
        this.STRINGS = BundledEnglishStrings;
        window.XSA_STRINGS = this.STRINGS;
        window.dispatchEvent(new CustomEvent("XSA:languageChanged"));
        if (lang === "EN") return;
        const href = this.LINK + `${lang}.json`;
        for (let attempt = 0; attempt < 3; attempt++) {
            if (controller.signal.aborted) return;
            const request = new AbortController();
            const abort = () => request.abort();
            controller.signal.addEventListener("abort", abort, {once: true});
            const timer = setTimeout(abort, 30000);
            let data: IString | undefined;
            try {
                const response = await fetch(href, {signal: request.signal});
                if (!response.ok) throw new HttpError(response.status, `HTTP ${response.status} while loading ${href}`);
                const json: unknown = await response.json();
                if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error("Invalid translation JSON");
                data = json as IString;
            } catch (error) {
                if (controller.signal.aborted || requestId !== this.requestId) return;
                console.warn("XiaoSuActivity translation download failed; using bundled English:", error);
                // 4xx 重試也不會變好（例如該語言檔不存在），直接放棄；5xx、逾時、網路錯誤才重試。
                if (error instanceof HttpError && error.status >= 400 && error.status < 500) return;
            } finally {
                clearTimeout(timer);
                controller.signal.removeEventListener("abort", abort);
            }
            if (!data) {
                if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 1000));
                continue;
            }
            if (requestId !== this.requestId) return;
            this.STRINGS = data;
            window.XSA_STRINGS = data;
            window.dispatchEvent(new CustomEvent("XSA:languageChanged"));
            return;
        }
    }

    public static get<T extends FirstStringKey>(firstKey: T, key: strKey<T>, ...param: unknown[]): string {
        return new STR(firstKey, key)
            .SlotReplace(...param)
            .Personalize()
            .S;
    }

}

class STR<T extends FirstStringKey> {
    private str: string;
    public get S(): string {
        return this.str;
    }

    public constructor(firstKey: T, key: strKey<T>) {
        if (Localization.STRINGS
            && Localization.STRINGS[firstKey]
            && Object.prototype.hasOwnProperty.call(Localization.STRINGS[firstKey], key)) {
            this.str = Localization.STRINGS[firstKey][key] as string;
        } else if (BundledEnglishStrings[firstKey]
            && Object.prototype.hasOwnProperty.call(BundledEnglishStrings[firstKey], key)) {
            // A hosted translation can briefly lag behind a new script build.
            this.str = BundledEnglishStrings[firstKey][key] as string;
        } else {
            this.str = "[STRING_RETRIEVAL_FAILED!!]";
        }
    }

    public SlotReplace(...param: unknown[]): STR<T> {
        this.str = this.str.replace(/\{([0-9]+)\}/g, (match, digits) => {
            const index = parseInt(digits, 10); // 将匹配到的数字字符串转换为数字索引
            const value = param[index];
            if (value === undefined || value === null) {
                console.error(`Index ${index} out of range in parameters array.`);
                return match;
            }
            // 不再用 try/catch 包住：toString 本身若出錯是真正的 bug，應該讓它浮現而不是被吞掉。
            return String(value);
        });
        return this;
    }

    public Personalize(): STR<T> {
        this.str = this.str.replace(/\{(he|her|it|they)\}/g, (match, pronoun) => {
            const key = pronoun as strKey<'Other'>;
            const value = Localization.STRINGS?.Other?.[key] ?? BundledEnglishStrings.Other?.[key];
            if (typeof value !== "string") {
                // 以前這裡 try/catch 抓不到「查不到」的情況，結果會把字面上的 "undefined" 塞進句子。
                console.error(`未获取到人称代词。{${pronoun}}`);
                return match;
            }
            return value;
        });
        return this;
    }

}
