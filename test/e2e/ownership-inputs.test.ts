import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const length = "function length<N extends comptime<uint32>>(value:uint32):uint32{return N;}";
const shape = "class Shape<N extends comptime<uint32>>{}";

test("a moved const cannot supply a static argument through a call or nominal header", () => {
    for (const expression of ["length<size>(1)", "new Shape<size>()"]) {
        const text = shape + length + "function run():void{const size=uint32(7);move(size);" + expression + ";}" + good;
        const result = check(text);
        assert.equal(result.kind(), Rejected, text);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), "LOCAL01");
        assert.equal(issue.span().start(), text.lastIndexOf("size"));
        assert.equal(issue.related().at(0).span().start(), text.indexOf("size="));
    }
});

test("static operand availability precedes runtime arguments and does not hide ordinary types", () => {
    const text = "const out=run();" + length;
    const nested = "function run():uint32{const size=uint32(7);return length<size>(length<size>(move(size)));}";
    const reader = observe(check(text + nested + good).program());
    assert.equal(reader.use(reader.item(0)).constant().low(), 7);
    const ordinary = "type size=boolean;function length<T>(value:uint32):uint32{return value;}";
    const after = "function run():uint32{const size=uint32(7);move(size);return length<size>(1);}";
    const result = check(text + ordinary + after + good);
    assert.equal(result.kind(), Accepted);
    const resolved = observe(result.program());
    assert.equal(resolved.use(resolved.item(0)).constant().low(), 1);
});
