import assert from "node:assert/strict";
import test from "node:test";
import { validate } from "./validator.mjs";

const entry = "@compute @workgroup_size(1) fn main() { linked(); }";
test("offline validator checks the complete linked module", () => {
    assert.equal(validate("fn linked() {}\n" + entry), null);
    assert.match(validate("fn linked() { let x: u32 = true; }\n" + entry).message, /type|match/i);
    assert.ok(validate("fn linked() {}"));
});

test("the first error points into UTF-8 native source", () => {
    const prefix = "// π 日本語\nfn linked() { ";
    const error = validate(prefix + "unknown(); }\n" + entry);
    assert.equal(error.offset, Buffer.byteLength(prefix));
});

test("capabilities belong to this selection", () => {
    const source = "enable f16; fn linked() { let x = sqrt(2.0h); }\n" + entry;
    assert.equal(validate(source, ["float16"]), null);
    assert.ok(validate(source));
});
