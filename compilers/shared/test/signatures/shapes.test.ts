import { meetsFields, type Headers, prepareShape, shapeField, type TypeId } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolved } from "../fixtures/declarations.ts";

// The types of the inputs of the last function, with everything that answers questions about them.
function inputs(source: string) {
    const { syntax, bindings, headers: tasks, reports } = resolved(source);
    const found = reports.hasErrors() ? reports.rejection(syntax).diagnostics.map(row => row.code) : [];
    assert.deepEqual(found, [], source);
    const callable = tasks.callableType(syntax, bindings.declarationAt(bindings.count() - 1));
    assert.ok(tasks.finishDomains(bindings, reports) && tasks.finishStorage(bindings, reports));
    const headers: Headers = tasks.publish(reports),
        types = headers.types();
    const list = Array.from({ length: types.parameterCount(callable) }, (_, slot) =>
        types.parameterType(callable, slot),
    );
    const site = syntax.span(syntax.file(0).root());
    for (const type of list) {
        assert.equal(prepareShape(bindings, headers, type, site, reports), true);
    }
    return {
        list,
        types,
        sendable: (type: TypeId) => headers.sendable(syntax, type, reports, site),
        field: (type: TypeId, name: string) => {
            const row = shapeField(bindings, headers, type, name);
            return row === null ? null : [row.position, row.type.position];
        },
        has: (type: TypeId, shape: TypeId) => meetsFields(bindings, headers, type, shape),
        members: (type: TypeId, shape: TypeId) => {
            return Array.from({ length: types.memberCount(type) }, (_, at) => types.member(type, at))
                .filter(member => meetsFields(bindings, headers, member, shape))
                .map(member => member.position);
        },
    };
}

test("a public field of a class or a record is found by its name", () => {
    const {
        list: [cat, row, number, text],
        field,
    } = inputs(`
        class Cat { private id: int32; readonly age: int32; name: string;
            constructor() { this.id = 1; this.age = 2; this.name = "a"; } speak(): void {} }
        function f(c: Cat, r: { name: string, age: int32 }, n: int32, s: string): void {}`);
    assert.ok(cat && row && number && text);
    assert.deepEqual(field(cat, "age"), [1, number.position]);
    assert.deepEqual(field(cat, "name"), [2, text.position]);
    assert.deepEqual(
        [field(row, "age"), field(row, "name")],
        [
            [0, number.position],
            [1, text.position],
        ],
    );
    for (const name of ["id", "speak", "other"]) {
        assert.equal(field(cat, name), null, name);
    }
    assert.deepEqual([field(row, "other"), field(number, "age"), field(text, "length")], [null, null, null]);
});

test("a field with a loan is no part of a shape", () => {
    const {
        list: [view],
        field,
    } = inputs(`
        class View { value: borrow<int32, x>; count: int32; constructor(x: int32) { this.value = x; this.count = 1; } }
        function f(v: View): void {}`);
    assert.ok(view);
    assert.equal(field(view, "value"), null);
    assert.notEqual(field(view, "count"), null);
});

test("the types of the fields have to be the same, and more fields are allowed", () => {
    const { list, has } = inputs(`
        class Box<T> { value: T; count: int32; constructor(value: owned<T>) { this.value = move(value); this.count = 0; } }
        function f(shape: { value: int32 }, a: Box<int32>, b: Box<string>, c: { value: int32, more: string }, d: { value: float64 },
            e: { value: int32 | null }, g: { more: string }, h: int32): void {}`);
    const [shape, ...others] = list;
    assert.ok(shape);
    assert.equal(has(shape, shape), true);
    assert.deepEqual(
        others.map(type => has(type, shape)),
        [true, false, true, false, false, false, false],
    );
});

test("only the outer set of fields can be larger", () => {
    const {
        list: [shape, larger],
        has,
    } = inputs("function f(shape: { p: { x: int32 } }, larger: { p: { x: int32, y: int32 } }): void {}");
    assert.ok(shape && larger);
    assert.equal(has(larger, shape), false);
});

test("the members of a union are asked one by one, and the union has no field itself", () => {
    const {
        list: [shape, union, person],
        field,
        has,
        members,
        types,
    } = inputs(`
        class Person { private id: int32; name: string; constructor() { this.id = 1; this.name = "a"; } }
        class Hidden { private name: string; constructor() { this.name = "a"; } }
        function f(shape: { name: string }, u: Person | Hidden | { name: string, age: int32 } | { name: int32 } | string | null, p: Person): void {}`);
    assert.ok(shape && union && person);
    assert.equal(field(union, "name"), null);
    assert.equal(has(union, shape), false);
    const found = members(union, shape);
    assert.equal(found.length, 2);
    assert.ok(found.includes(person.position));
    assert.deepEqual(
        found,
        Array.from({ length: types.alternativeCount(union) }, (_, at) => types.alternative(union, at))
            .filter(type => has(type, shape))
            .map(type => type.position),
    );
    assert.deepEqual(members(person, shape), [person.position]);
});

test("a class cannot hold itself through a record", () => {
    for (const [field, codes] of [
        ["{ next: Node }", ["SIG06"]],
        ["{ next: Node | null }", ["SIG06"]],
        ["{ next: Block<Node> }", []],
        ["{ next: Node }[]", []],
    ] as const) {
        const { syntax, bindings, headers, reports } = resolved(
            `class Node { row: ${field}; constructor(row: owned<${field}>) { this.row = move(row); } } import { Block } from "lang:storage";`,
        );
        headers.finishStorage(bindings, reports);
        assert.deepEqual(
            reports.hasErrors() ? reports.rejection(syntax).diagnostics.map(row => row.code) : [],
            codes,
            field,
        );
    }
});

test("a record can go to another thread if all its fields can", () => {
    const { list, sendable } =
        inputs(`function f(a: { a: int32, b: string }, b: { a: int32, b: () => void }, c: { a: { b: () => void } },
        d: { a: int32 } | { b: () => void }): void {}`);
    assert.deepEqual(list.map(sendable), [true, false, false, false]);
});
