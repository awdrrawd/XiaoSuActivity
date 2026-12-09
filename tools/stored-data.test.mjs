import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// 與 test-startup.cjs 相同做法：用 typescript 轉譯 src 裡的 .ts 後直接執行，不需要另外建置。
const ts = createRequire(import.meta.url)('typescript');
const source = fs.readFileSync(fileURLToPath(new URL('../src/storedData.ts', import.meta.url)), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, { exports });
const { parseStoredData, inspectStoredData } = exports;

test('valid stored data is returned as an object', () => {
    const data = parseStoredData(JSON.stringify({ version: '0.4.4', data: {}, settings: {} }));
    assert.equal(data.version, '0.4.4');
});

test('corrupted storage never throws and falls back to null', () => {
    for (const bad of [null, undefined, '', 'not json', '{"version":', '[]', 'null', '42', '"str"', '{}', '{"version":1}']) {
        assert.equal(parseStoredData(bad), null, `input: ${String(bad)}`);
    }
});

test('inspectStoredData explains why a save was rejected, so the cause is never silently lost', () => {
    assert.match(inspectStoredData('not json').reason, /^invalid JSON: /);
    assert.equal(inspectStoredData('[]').reason, 'not a JSON object');
    assert.equal(inspectStoredData('{}').reason, 'missing version');
    assert.equal(inspectStoredData('').reason, 'empty or failed to decompress');
    assert.equal(inspectStoredData(null).reason, 'empty or failed to decompress');
    const ok = inspectStoredData('{"version":"1"}');
    assert.equal(ok.data.version, '1');
    assert.equal(ok.reason, undefined);
});
