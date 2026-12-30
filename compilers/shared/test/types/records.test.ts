import {
    budgetWork,
    Counter,
    explicitCopy,
    implicitCopy,
    kindAbsence,
    kindBoolean,
    kindList,
    kindInt32,
    kindNominal,
    DeclarationId,
    kindString,
    RecordFields,
    Reports,
    rowCount,
    Substitutions,
    supportsCopy,
    supportsPlain,
    type TypeId,
    TypeList,
    Types,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { limitsOf } from "../fixtures/project.ts";
import { parsed, resolved } from "../fixtures/declarations.ts";

const { syntax, reports } = parsed("function main(): void {}");
const site = syntax.span(syntax.file(0).root());

function recordOf(types: Types, ...fields: [string, TypeId][]): TypeId {
    const row = new RecordFields();
    for (const [name, type] of fields) {
        row.append(name, type);
    }
    const type = types.record(row, reports, site);
    assert.ok(type);
    return type;
}

function listOf(...types: TypeId[]): TypeList {
    const list = new TypeList();
    for (const type of types) {
        list.append(type);
    }
    return list;
}

test("a record is the set of its names with their types, whatever order they are written in", () => {
    const types = new Types(),
        number = types.primitive(kindInt32),
        text = types.primitive(kindString);
    const person = recordOf(types, ["name", text], ["age", number]);
    assert.equal(recordOf(types, ["age", number], ["name", text]).position, person.position);
    const others = [
        recordOf(types, ["name", number], ["age", text]),
        recordOf(types, ["name", text]),
        recordOf(types, ["age", number]),
        recordOf(types, ["name", text], ["age", number], ["nick", text]),
        recordOf(types, ["name", text], ["ages", number]),
    ];
    assert.equal(new Set([person, ...others].map(type => type.position)).size, 6);
    assert.deepEqual(
        [0, 1].map(position => types.fieldName(person, position)),
        ["age", "name"],
    );
    assert.equal(types.argument(person, 0).position, number.position);
    assert.equal(types.fieldPosition(person, "name"), 1);
    // A name of another record.
    assert.equal(types.fieldPosition(person, "nick"), null);
    assert.equal(types.fieldPosition(person, "unknown"), null);
    assert.throws(() => types.fieldName(person, 2), RangeError);
    assert.throws(() => types.fieldName(number, 0), /Expected a record/);
});

test("the positions follow the numbers of the characters and not the units of UTF-16", () => {
    const types = new Types(),
        number = types.primitive(kindInt32);
    // U+FF21 comes before U+20000, whose first unit is 0xD840.
    const names = ["\u{20000}", "\uff21", "b", "ab", "a", "é", "e\u0301", "__proto__", "constructor"];
    const wide = recordOf(types, ...names.map((name): [string, TypeId] => [name, number]));
    const found = names.map((_, position) => types.fieldName(wide, position));
    assert.deepEqual(found, ["__proto__", "a", "ab", "b", "constructor", "e\u0301", "é", "\uff21", "\u{20000}"]);
    for (const [position, name] of found.entries()) {
        assert.equal(types.fieldPosition(wide, name), position);
    }
});

test("a record needs a field, and has each name once", () => {
    const types = new Types(),
        number = types.primitive(kindInt32);
    assert.throws(() => recordOf(types), /needs a field/);
    assert.throws(() => recordOf(types, ["a", number], ["b", number], ["a", number]), /a name twice/);
});

test("a record can be copied as all its fields can", () => {
    const types = new Types(),
        number = types.primitive(kindInt32),
        text = types.primitive(kindString);
    const owner = new DeclarationId(0);
    types.bounds.declareTransfer(owner, null, explicitCopy.grant);
    const handle = types.nominal(owner, listOf(), kindNominal),
        list = types.library(kindList, listOf(number));
    const plain = recordOf(types, ["a", number], ["b", text]);
    const maybe = types.union(listOf(plain, handle), reports, site);
    assert.ok(maybe);
    const rows: [TypeId, boolean, boolean][] = [
        [plain, true, true],
        [recordOf(types, ["a", plain], ["b", plain]), true, true],
        [recordOf(types, ["a", handle]), true, false],
        [recordOf(types, ["a", plain], ["b", maybe]), true, false],
        [recordOf(types, ["a", plain], ["b", recordOf(types, ["a", list])]), false, false],
    ];
    for (const [type, explicit, implicit] of rows) {
        assert.equal(supportsCopy(types, type, explicitCopy, reports, site), explicit);
        assert.equal(supportsCopy(types, type, implicitCopy, reports, site), implicit);
    }
    // Each record names the one before it twice, so there are 2 ** 60 ways to the first.
    let deep = plain;
    for (let depth = 0; depth < 60; depth += 1) {
        deep = recordOf(types, ["a", deep], ["b", deep]);
    }
    assert.equal(supportsCopy(types, deep, implicitCopy, reports, site), true);
    const paths = types.layouts.expand(types, deep, reports, site);
    assert.ok(paths);
    assert.equal(rowCount(paths), 0);
});

test("plain storage charges the fields of each distinct record once", () => {
    const types = new Types(),
        number = types.primitive(kindInt32);
    const inner = recordOf(types, ["x", number], ["y", number]);
    const outer = recordOf(types, ["a", inner], ["b", inner]);
    for (const work of [3, 4]) {
        const check = new Reports(limitsOf({ work }), new Counter(budgetWork, work));
        assert.equal(supportsPlain(types, outer, check, site), work === 4);
        assert.equal(check.stopped(), work === 3);
    }
});

test("a type argument reaches the fields of a record, and equal members of a union become one", () => {
    const { syntax, bindings, headers, reports } = resolved("function open<T>(x: T): T { return x; }");
    const owner = bindings.declarationAt(0),
        types = headers.editTypes(),
        site = syntax.span(bindings.definition(owner));
    const variable = types.resultType(headers.callableType(syntax, owner)),
        number = types.primitive(kindInt32),
        flag = types.primitive(kindBoolean);
    const open = recordOf(types, ["value", variable], ["flag", flag]),
        closed = recordOf(types, ["flag", flag], ["value", number]);
    const either = types.union(listOf(open, closed), reports, site);
    assert.ok(either);
    const substitution = new Substitutions(null),
        environment = substitution.bind(types, owner, listOf(number), reports, site);
    assert.ok(environment);
    for (const template of [open, either, closed]) {
        const image = substitution.project(types, environment, template, reports, site);
        assert.ok(image);
        assert.equal(image.position, closed.position);
    }
});

const view = `
    class View { value: borrow<int8, x>; constructor(x: int8) { this.value = x; } }`;

// Each loan of the result: the names on the way to it, the input, and how many of the last steps are steps in the input.
function origins(source: string): string[] {
    const { syntax, bindings, headers, reports } = resolved(view + source);
    const found = reports.hasErrors() ? reports.rejection(syntax).diagnostics.map(row => row.code) : [];
    assert.deepEqual(found, [], source);
    const types = headers.editTypes(),
        owner = bindings.declarationAt(bindings.count() - 1);
    const binding = types.resultBinding(headers.callableType(syntax, owner));
    return Array.from({ length: binding.count() }, (_, row) => {
        const origin = binding.at(row);
        const steps = Array.from(
            { length: origin.fieldCount() },
            (_, depth) => types.stepName(binding.field(row, depth)) ?? ".",
        );
        return steps.join(" ") + " < " + origin.parameter + (origin.inputDepth === null ? "" : " " + origin.inputDepth);
    });
}

test("the fields of a record keep their loans apart, in the order of the names", () => {
    const text =
        "function f(x: owned<View>, y: owned<View>): origins<{ b: View, n: int32, a: View }, { a: x; b: y }> { while (true) {} }";
    assert.deepEqual(origins(text), ["a . < 0 1", "b . < 1 1"]);
    assert.deepEqual(origins("function f(x: owned<View>): { inner: { v: View } } { while (true) {} }"), [
        "inner v . < 0 1",
    ]);
});

test("the input begins where the result has its type, and not where a name fits", () => {
    assert.deepEqual(
        origins(
            "function f(r: owned<{ a: View, b: View }>): { a: { a: View, b: View }, b: int32 } { while (true) {} }",
        ),
        ["a a . < 0 2", "a b . < 0 2"],
    );
    assert.deepEqual(
        origins(
            "type R = { a: View, b: View }; function f(r: owned<R>): { b: int32, a: { a: R, b: int32 } } { while (true) {} }",
        ),
        ["a a a . < 0 2", "a a b . < 0 2"],
    );
    const pair =
        "class Pair<T> { a: origins<T, x>; b: origins<T, y>; constructor(x: owned<T>, y: owned<T>) { this.a = move(x); this.b = move(y); } }";
    assert.deepEqual(
        origins(pair + " function f(r: owned<Pair<View>>): Pair<Pair<View>> { while (true) {} }").map(row =>
            row.slice(-3),
        ),
        ["0 2", "0 2", "0 2", "0 2"],
    );
});

test("below an array and a union a record has one origin", () => {
    assert.deepEqual(
        origins("function f(r: owned<{ a: View, b: View }[]>): { a: View, b: View }[] { while (true) {} }"),
        [" < 0"],
    );
    assert.deepEqual(
        origins("function f(r: owned<{ a: View, b: View } | null>): { a: View, b: View } | null { while (true) {} }"),
        [" < 0"],
    );
});

test("a type argument does not change the steps", () => {
    const { syntax, bindings, headers, reports } = resolved(
        view +
            `
        class Box<T> { r: origins<{ a: View, b: T }, r>; constructor(r: owned<{ a: View, b: T }>) { this.r = move(r); } }
        function closed(x: owned<Box<int32>>): Box<int32> { while (true) {} }
        function both(x: owned<Box<View>>): Box<View> { while (true) {} }`,
    );
    assert.equal(reports.errorCount(), 0);
    const types = headers.editTypes(),
        last = bindings.count();
    for (const [back, count] of [
        [2, 1],
        [1, 2],
    ] as const) {
        const binding = types.resultBinding(headers.callableType(syntax, bindings.declarationAt(last - back)));
        assert.equal(binding.count(), count);
        assert.equal(types.stepName(binding.field(0, 1)), "a");
    }
});

test("a map of origins names the fields of the record", () => {
    for (const map of ["{ a: x; c: y }", "{ a: x; a: y; b: y }"]) {
        const { reports, syntax } = resolved(
            view +
                "function f(x: owned<View>, y: owned<View>): origins<{ a: View, b: View }, " +
                map +
                "> { while (true) {} }",
        );
        const name = (view + "function f(x: owned<View>, y: owned<View>): origins<{ a: View, b: View }, ").length + 8;
        assert.ok(
            reports.rejection(syntax).diagnostics.some(row => row.code === "ORIGIN01" && row.site.start === name),
            map,
        );
    }
});

test("a union names the same union without null, and only if the program has that type", () => {
    const types = new Types();
    const number = types.primitive(kindInt32),
        text = types.primitive(kindString),
        flag = types.primitive(kindBoolean),
        absent = types.primitive(kindAbsence);
    const union = (...members: TypeId[]): TypeId => {
        const type = types.union(listOf(...members), reports, site);
        assert.ok(type);
        return type;
    };
    const wide = union(number, text, absent);
    const other = union(number, flag, absent);
    const count = types.count();
    assert.equal(types.withoutAbsence(wide).position, wide.position);
    assert.equal(types.count(), count, "The question adds no type");
    const present = union(text, number);
    assert.equal(types.withoutAbsence(wide).position, present.position);
    assert.equal(types.withoutAbsence(present).position, present.position);
    assert.equal(types.withoutAbsence(other).position, other.position);
    // The payload of an optional value is no union.
    const optional = union(number, absent);
    for (const type of [optional, number, absent]) {
        assert.equal(types.withoutAbsence(type).position, type.position);
    }
});
