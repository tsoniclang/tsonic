import { Substitutions, TypeList } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolved } from "../fixtures/declarations.ts";

const classes = `
    class Plain { value:int8; constructor(){this.value=0;} }
    class View { value:borrow<int8,x>; constructor(x:int8){this.value=x;} }
    class Wrapper<A,B> { left:origins<A,a>; right:origins<B,b>; constructor(a:owned<A>,b:owned<B>){
        this.left=move(a);this.right=move(b);
    }}
`;

function project(result: string, actual: string) {
    const { bindings, syntax, headers, reports } = resolved(
        classes +
            "function open<T>(x:" +
            result +
            "):" +
            result +
            "{while(true){}}" +
            "function closed(x:" +
            actual +
            "):" +
            actual +
            "{while(true){}}",
    );
    assert.equal(reports.errorCount(), 0, actual);
    const owner = bindings.declarationAt(bindings.count() - 2);
    const types = headers.editTypes();
    const template = headers.callableType(syntax, owner);
    const closed = headers.callableType(syntax, bindings.declarationAt(bindings.count() - 1));
    const concrete = types.resultType(closed);
    const argumentsList = new TypeList();
    argumentsList.append(result === "T" ? concrete : types.argument(concrete, 0));
    const substitution = new Substitutions(null);
    const site = syntax.span(bindings.definition(owner));
    const environment = substitution.bind(types, owner, argumentsList, reports, site);
    assert.ok(environment);
    const image = substitution.project(types, environment, template, reports, site);
    assert.ok(image);
    assert.equal(types.resultType(image).position, concrete.position);
    return { types, template, closed, image };
}

test("closed empty result subtrees have exactly the explicitly written callable identity", () => {
    for (const value of ["int8", "Plain"]) {
        const { types, template, closed, image } = project("T", value);
        assert.equal(types.resultBinding(template).count(), 1);
        assert.equal(types.resultBinding(image).count(), 0);
        assert.equal(image.position, closed.position);
    }
});

test("stored grants and closure environments retain the input that supplies them", () => {
    for (const value of ["View", "()=>int8"]) {
        const { types, image, closed } = project("T", value);
        const binding = types.resultBinding(image);
        assert.equal(binding.count(), 1);
        assert.equal(binding.at(0).parameter, 0);
        assert.equal(image.position, closed.position);
        const path = binding.at(0);
        if (value === "View") {
            assert.ok(path.shape.leaf());
            assert.ok(path.access.read());
            assert.equal(path.fieldCount(), 1);
        } else {
            assert.ok(path.shape.common());
            assert.ok(path.access.value());
            assert.equal(path.fieldCount(), 0);
        }
    }
});

test("substitution drops the empty field alone in a mixed result", () => {
    const { types, template, closed, image } = project("Wrapper<T,View>", "Wrapper<int8,View>");
    const original = types.resultBinding(template);
    const remaining = types.resultBinding(image);
    assert.equal(original.count(), 2);
    assert.equal(remaining.count(), 1);
    assert.equal(remaining.field(0, 0).position, original.field(1, 0).position);
    assert.equal(remaining.at(0).parameter, 0);
    assert.equal(remaining.at(0).access.read(), true);
    assert.equal(image.position, closed.position);
});

test("a nullable requirement keeps a shared origin only when its closed arm carries a loan", () => {
    for (const value of ["int32", "View"]) {
        const { reports } = resolved(
            classes +
                `
            interface Source<T> { next(): T | null; }
            class Counter implements Source<${value}> { next(): ${value} | null { return null; } }
        `,
        );
        assert.equal(reports.errorCount(), 0, value);
    }
});
