import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveHeaders } from "../../dist/signatures/headers.js";
import { bound } from "../fixtures/declarations.ts";

test("headers share semantic result and callable types", () => {
    const { syntax, reports, bindings } = bound("function helper(): boolean {}\nexport function main(): void {}\nfunction third(): boolean {}");
    const headers = resolveHeaders(syntax, bindings, reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    assert.equal(headers.count(), 3);
    assert.equal(reports.errorCount(), 0);
    const types = headers.types();
    assert.equal(types.count(), 4);
    const helper = bindings.declarationAt(0);
    const main = bindings.declarationAt(1);
    const third = bindings.declarationAt(2);
    assert.equal(types.kind(headers.resultType(helper)), "Boolean");
    assert.equal(types.kind(headers.resultType(main)), "Void");
    assert.equal(types.kind(headers.resultType(third)), "Boolean");
    assert.equal(types.kind(headers.callableType(helper)), "Callable");
    assert.equal(types.kind(headers.callableType(main)), "Callable");
    assert.equal(types.kind(headers.callableType(third)), "Callable");
    assert.equal(headers.resultType(helper).index(), headers.resultType(third).index());
    assert.equal(headers.callableType(helper).index(), headers.callableType(third).index());
    assert.notEqual(headers.resultType(main).index(), headers.resultType(helper).index());
    assert.notEqual(headers.callableType(main).index(), headers.callableType(helper).index());
    assert.equal(types.resultType(headers.callableType(helper)).index(), headers.resultType(helper).index());
    assert.equal(types.resultType(headers.callableType(main)).index(), headers.resultType(main).index());
    assert.equal(headers.annotation(helper).index(), syntax.child(bindings.definition(helper), 1).index());
    assert.equal(headers.annotation(main).index(), syntax.child(bindings.definition(main), 1).index());
    assert.equal(headers.annotation(third).index(), syntax.child(bindings.definition(third), 1).index());
    assert.throws(() => types.resultType(headers.resultType(helper)));
});

test("opposite result order keeps semantic kinds", () => {
    const { syntax, reports, bindings } = bound("function a(): void {} function b(): boolean {}");
    const headers = resolveHeaders(syntax, bindings, reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    assert.equal(headers.count(), 2);
    const first = bindings.declarationAt(0);
    const second = bindings.declarationAt(1);
    const types = headers.types();
    assert.equal(types.kind(headers.resultType(first)), "Void");
    assert.equal(types.kind(headers.resultType(second)), "Boolean");
    assert.equal(types.kind(headers.callableType(first)), "Callable");
    assert.equal(types.kind(headers.callableType(second)), "Callable");
    assert.equal(types.resultType(headers.callableType(first)).index(), headers.resultType(first).index());
    assert.equal(types.resultType(headers.callableType(second)).index(), headers.resultType(second).index());
});

test("duplicate declarations resolve independent headers with only BIND01", () => {
    const { syntax, reports, bindings } = bound("function a(): boolean {} function a(): void {}");
    assert.equal(reports.errorCount(), 0);
    const headers = resolveHeaders(syntax, bindings, reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    assert.equal(headers.count(), 2);
    const first = bindings.declarationAt(0);
    const second = bindings.declarationAt(1);
    const types = headers.types();
    assert.equal(types.kind(headers.resultType(first)), "Boolean");
    assert.equal(types.kind(headers.resultType(second)), "Void");
    assert.notEqual(headers.resultType(first).index(), headers.resultType(second).index());
    assert.equal(headers.annotation(first).index(), syntax.child(bindings.definition(first), 1).index());
    assert.equal(headers.annotation(second).index(), syntax.child(bindings.definition(second), 1).index());
    assert.equal(reports.errorCount(), 1);
    const after = reports.rejection(syntax);
    assert.equal(after.count(), 1);
    assert.equal(after.at(0).code(), "BIND01");
});

test("interface matching uses closed headers, never a callee body or a receiver-independent cache key", () => {
    const text = "interface Compare<T>{compare(a:this, b:T):boolean;}" +
        "class Left implements Compare<string>{compare(one:Left,two:string):boolean{return missing;}}" +
        "class Right implements Compare<string>{compare(one:Right,two:string):boolean{}}";
    const { syntax, reports, bindings } = bound(text);
    const headers = resolveHeaders(syntax, bindings, reports);
    assert.ok(headers);
    assert.equal(reports.errorCount(), 0);
    const required = bindings.declarationAt(1);
    const self = headers.types().parameterType(headers.callableType(required), 0);
    assert.equal(headers.types().selfOwner(self).index(), 0);
    for (const owner of [2, 4]) {
        const claims = syntax.implementations(syntax.definition(owner));
        assert.ok(claims);
        const head = syntax.constraintHead(syntax.child(claims, 0));
        assert.equal(headers.implementation(head, required), owner + 1);
        const actual = headers.callableType(bindings.declarationAt(owner + 1));
        const receiver = headers.types().parameterType(actual, 0);
        assert.equal(headers.types().nominalOwner(receiver).index(), owner);
    }
});
