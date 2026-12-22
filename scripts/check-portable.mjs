import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as api from "@tsonic/host";
import { check, describe, frontend } from "@tsonic/host/build";

const changed = process.argv[2] === "--changed";
if (process.argv.length !== (changed ? 3 : 2)) throw Error("Usage: node scripts/check-portable.mjs [--changed]");
const input = await frontend();
const inventory = createHash("sha256");
let operations = 0;
let modified = false;
for (const file of input.files) {
    const {path, bytes, external} = file;
    inventory.update(JSON.stringify([path,bytes.length])).update(bytes);
    if (external) operations += external.operations.length;
    if (!changed || path !== "model/range.ts") continue;
    assert.equal(modified, false);
    assert.equal(external, undefined);
    const line = "return start <= length && width <= length - start;";
    const before = new TextDecoder().decode(bytes);
    assert.equal(before.split(line).length, 2);
    file.bytes = Buffer.from(before.replace(line, "return width;"));
    modified = true;
}
assert.equal(modified, changed);
const {result} = await check(api, input, {standalone:true});
const sources = input.files.length;
const kind = api.outcomeKind(result);
const receipt = {baseline:inventory.digest("hex"), sources, operations, kind};
if (changed) {
    assert.equal(kind, "Rejected");
    assert.throws(() => api.checkedProgram(result));
    assert.equal(api.diagnosticCount(result), 1);
    const source = api.diagnosticPath(result,0);
    const start = api.diagnosticStart(result,0);
    const code = api.diagnosticCode(result,0);
    assert.deepEqual([source, start, code, api.diagnosticLine(result,0), api.diagnosticColumn(result,0)],
        ["model/range.ts", 141, "BODY02", 3, 11]);
    console.log(JSON.stringify({...receipt, source, start, code}));
} else {
    assert.equal(kind, "Accepted", describe(api, result));
    assert.equal(api.moduleCount(result), sources);
    const modules = new Set(Array.from({length:sources}, (_,i) => api.moduleName(result,i)));
    assert.deepEqual(modules, new Set(input.spec.roots));
    const entries = api.entryCount(result);
    const names = new Set();
    for (let i = 0; i < entries; ++i) {
        names.add(api.entryName(result,i));
        assert.ok(api.entryLinked(result,i));
    }
    assert.ok(names.has("checkSource") && names.has("fits"));
    console.log(JSON.stringify({...receipt, declarations:api.declarationCount(result), entries}));
}
