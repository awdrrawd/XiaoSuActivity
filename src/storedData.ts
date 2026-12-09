export type StoredDataParseResult =
    | { data: Record<string, unknown>; reason?: undefined }
    | { data: null; reason: string };

/**
 * 解析 ExtensionStorage 解壓縮後的文字，並說明為什麼失敗。
 * 存檔損毀（解壓縮失敗、不是合法 JSON、不是物件、缺少 version）時 data 為 null，
 * 讓呼叫端退回預設資料，而不是讓整個 mod 載入失敗；reason 讓呼叫端能記錄真正的原因。
 * 只攔截 JSON.parse 的 SyntaxError，其他非預期錯誤照常往外拋，不被當成「存檔損毀」。
 */
export function inspectStoredData(text: string | null | undefined): StoredDataParseResult {
    if (typeof text !== "string" || text.length === 0) return { data: null, reason: "empty or failed to decompress" };
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch (error) {
        if (error instanceof SyntaxError) return { data: null, reason: `invalid JSON: ${error.message}` };
        throw error;
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { data: null, reason: "not a JSON object" };
    if (typeof (parsed as Record<string, unknown>).version !== "string") return { data: null, reason: "missing version" };
    return { data: parsed as Record<string, unknown> };
}

export function parseStoredData(text: string | null | undefined): Record<string, unknown> | null {
    return inspectStoredData(text).data;
}
