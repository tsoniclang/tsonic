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

function project(result: string, actual: string, mode: "read" | "owned" | "independent" = "read") {
    const input = (type: string) => (mode === "owned" ? `owned<${type}>` : type);
    const output = (type: string) => (mode === "independent" ? `origins<${type}, never>` : type);
    const { bindings, syntax, headers, reports } = resolved(
        classes +
            `
            function open<T>(x: ${input(result)}): ${output(result)} { while (true) {} }
            function closed(x: ${input(actual)}): ${output(actual)} { while (true) {} }
        `,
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
        // A checked generic can carry backing stored in T. The concrete
        // read signature also permits a direct loan of its argument.
        assert.notEqual(image.position, closed.position);
        assert.equal(types.resultBinding(closed).at(0).inputDepth, null);
        const path = binding.at(0);
        if (value === "View") {
            assert.equal(path.inputDepth, 1);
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

test("projection agrees with the same carried or explicitly independent result contract", () => {
    for (const value of ["View", "()=>int8"]) {
        const kept = project("T", value, "owned");
        assert.equal(kept.image.position, kept.closed.position);
        const binding = kept.types.resultBinding(kept.image);
        assert.equal(binding.count(), 1);
        assert.equal(binding.at(0).parameter, 0);
        const free = project("T", value, "independent");
        assert.equal(free.image.position, free.closed.position);
        assert.equal(free.types.resultBinding(free.image).count(), 0);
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

test("a concrete receiver loan cannot replace a carried nullable interface result", () => {
    for (const value of ["int32", "View"]) {
        const { reports, syntax } = resolved(
            classes +
                `
            interface Source<T> { next(): T | null; }
            class Counter implements Source<${value}> { next(): ${value} | null { return null; } }
        `,
        );
        const codes = reports.hasErrors() ? reports.rejection(syntax).diagnostics.map(row => row.code) : [];
        assert.deepEqual(codes, value === "View" ? ["IMPL02"] : [], value);
    }
});

test("matching independent nullable results need no receiver loan", () => {
    for (const value of ["int32", "View"]) {
        const { reports } = resolved(
            classes +
                `
            interface Source<T> { next(): origins<T | null, never>; }
            class Counter implements Source<${value}> { next(): origins<${value} | null, never> { return null; } }
        `,
        );
        assert.equal(reports.errorCount(), 0, value);
    }
});
