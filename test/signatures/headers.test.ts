import { typeName } from "../../dist/model/type-names.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveHeaders } from "../../dist/signatures/headers.js";
import { bound } from "../fixtures/declarations.ts";

test("headers share semantic result and callable types", () => {
    const { syntax, reports, bindings } = bound("function helper(): boolean {}\nexport function main(): void {}\nfunction third(): boolean {}");
    const headers = resolveHeaders(bindings, reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    assert.equal(headers.count(), 3);
    assert.equal(reports.errorCount(), 0);
    const types = headers.types();
    assert.equal(types.count(), 4);
    const helper = bindings.declarationAt(0);
    const main = bindings.declarationAt(1);
    const third = bindings.declarationAt(2);
    assert.equal(typeName(types.kind(headers.resultType(syntax, helper))), "Boolean");
    assert.equal(typeName(types.kind(headers.resultType(syntax, main))), "Void");
    assert.equal(typeName(types.kind(headers.resultType(syntax, third))), "Boolean");
    assert.equal(typeName(types.kind(headers.callableType(syntax, helper))), "Callable");
    assert.equal(typeName(types.kind(headers.callableType(syntax, main))), "Callable");
    assert.equal(typeName(types.kind(headers.callableType(syntax, third))), "Callable");
    assert.equal(headers.resultType(syntax, helper).index(), headers.resultType(syntax, third).index());
    assert.equal(headers.callableType(syntax, helper).index(), headers.callableType(syntax, third).index());
    assert.notEqual(headers.resultType(syntax, main).index(), headers.resultType(syntax, helper).index());
    assert.notEqual(headers.callableType(syntax, main).index(), headers.callableType(syntax, helper).index());
    assert.equal(types.resultType(headers.callableType(syntax, helper)).index(), headers.resultType(syntax, helper).index());
    assert.equal(types.resultType(headers.callableType(syntax, main)).index(), headers.resultType(syntax, main).index());
    assert.equal(headers.annotation(syntax, helper).index(), syntax.child(bindings.definition(helper), 1).index());
    assert.equal(headers.annotation(syntax, main).index(), syntax.child(bindings.definition(main), 1).index());
    assert.equal(headers.annotation(syntax, third).index(), syntax.child(bindings.definition(third), 1).index());
    assert.throws(() => types.resultType(headers.resultType(syntax, helper)));
});

test("opposite result order keeps semantic kinds", () => {
    const { syntax, reports, bindings } = bound("function a(): void {} function b(): boolean {}");
    const headers = resolveHeaders(bindings, reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    assert.equal(headers.count(), 2);
    const first = bindings.declarationAt(0);
    const second = bindings.declarationAt(1);
    const types = headers.types();
    assert.equal(typeName(types.kind(headers.resultType(syntax, first))), "Void");
    assert.equal(typeName(types.kind(headers.resultType(syntax, second))), "Boolean");
    assert.equal(typeName(types.kind(headers.callableType(syntax, first))), "Callable");
    assert.equal(typeName(types.kind(headers.callableType(syntax, second))), "Callable");
    assert.equal(types.resultType(headers.callableType(syntax, first)).index(), headers.resultType(syntax, first).index());
    assert.equal(types.resultType(headers.callableType(syntax, second)).index(), headers.resultType(syntax, second).index());
});

test("duplicate declarations resolve independent headers with only BIND01", () => {
    const { syntax, reports, bindings } = bound("function a(): boolean {} function a(): void {}");
    assert.equal(reports.errorCount(), 0);
    const headers = resolveHeaders(bindings, reports);
    if (headers === null) assert.fail("Unexpected stop during header resolution");
    assert.equal(headers.count(), 2);
    const first = bindings.declarationAt(0);
    const second = bindings.declarationAt(1);
    const types = headers.types();
    assert.equal(typeName(types.kind(headers.resultType(syntax, first))), "Boolean");
    assert.equal(typeName(types.kind(headers.resultType(syntax, second))), "Void");
    assert.notEqual(headers.resultType(syntax, first).index(), headers.resultType(syntax, second).index());
    assert.equal(headers.annotation(syntax, first).index(), syntax.child(bindings.definition(first), 1).index());
    assert.equal(headers.annotation(syntax, second).index(), syntax.child(bindings.definition(second), 1).index());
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
    const headers = resolveHeaders(bindings, reports);
    assert.ok(headers);
    assert.equal(reports.errorCount(), 0);
    const required = bindings.declarationAt(1);
    const self = headers.types().parameterType(headers.callableType(syntax, required), 0);
    assert.equal(headers.types().selfOwner(self).index(), 0);
    for (const owner of [2, 4]) {
        const claims = syntax.implementations(syntax.definition(owner));
        assert.ok(claims);
        const head = syntax.constraintHead(syntax.child(claims, 0));
        assert.equal(headers.implementation(head, required)?.index(), owner + 1);
        const actual = headers.callableType(syntax, bindings.declarationAt(owner + 1));
        const receiver = headers.types().parameterType(actual, 0);
        assert.equal(headers.types().nominalOwner(receiver).index(), owner);
    }
});
