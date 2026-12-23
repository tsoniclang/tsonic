import {
    explicitCopy, implicitCopy, kindBoolean, kindGuard, kindInt32, kindShared, kindString, RecordFields, rowCount, Substitutions, supportsCopy,
    type TypeId, TypeList, Types,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed, resolved } from "../fixtures/declarations.ts";

const { syntax, reports } = parsed("function main(): void {}");
const site = syntax.span(syntax.file(0).root());

function recordOf(types: Types, ...fields: [string, TypeId][]): TypeId {
    const row = new RecordFields();
    for (const [name, type] of fields) row.append(name, type);
    const type = types.record(row, reports, site);
    assert.ok(type);
    return type;
}

function listOf(...types: TypeId[]): TypeList {
    const list = new TypeList();
    for (const type of types) list.append(type);
    return list;
}

test("a record is the set of its names with their types, whatever order they are written in", () => {
    const types = new Types(), number = types.primitive(kindInt32), text = types.primitive(kindString);
    const person = recordOf(types, ["name", text], ["age", number]);
    assert.equal(recordOf(types, ["age", number], ["name", text]).position, person.position);
    const others = [recordOf(types, ["name", number], ["age", text]), recordOf(types, ["name", text]), recordOf(types, ["age", number]),
        recordOf(types, ["name", text], ["age", number], ["nick", text]), recordOf(types, ["name", text], ["ages", number])];
    assert.equal(new Set([person, ...others].map(type => type.position)).size, 6);
    assert.deepEqual([0, 1].map(position => types.fieldName(person, position)), ["age", "name"]);
    assert.equal(types.argument(person, 0).position, number.position);
    assert.equal(types.fieldPosition(person, "name"), 1);
    // A name of another record.
    assert.equal(types.fieldPosition(person, "nick"), null);
    assert.equal(types.fieldPosition(person, "unknown"), null);
    assert.throws(() => types.fieldName(person, 2), RangeError);
    assert.throws(() => types.fieldName(number, 0), /Expected a record/);
});

test("the positions follow the numbers of the characters and not the units of UTF-16", () => {
    const types = new Types(), number = types.primitive(kindInt32);
    // U+FF21 comes before U+20000, whose first unit is 0xD840.
    const names = ["\u{20000}", "\uff21", "b", "ab", "a", "é", "e\u0301", "__proto__", "constructor"];
    const wide = recordOf(types, ...names.map((name): [string, TypeId] => [name, number]));
    const found = names.map((_, position) => types.fieldName(wide, position));
    assert.deepEqual(found, ["__proto__", "a", "ab", "b", "constructor", "e\u0301", "é", "\uff21", "\u{20000}"]);
    for (const [position, name] of found.entries()) assert.equal(types.fieldPosition(wide, name), position);
});

test("a record needs a field, and has each name once", () => {
    const types = new Types(), number = types.primitive(kindInt32);
    assert.throws(() => recordOf(types), /needs a field/);
    assert.throws(() => recordOf(types, ["a", number], ["b", number], ["a", number]), /a name twice/);
});

test("a record can be copied as all its fields can", () => {
    const types = new Types(), number = types.primitive(kindInt32), text = types.primitive(kindString);
    const shared = types.library(kindShared, listOf(number)), guard = types.library(kindGuard, listOf(number));
    const plain = recordOf(types, ["a", number], ["b", text]);
    const maybe = types.union(listOf(plain, shared), reports, site);
    assert.ok(maybe);
    const rows: [TypeId, boolean, boolean][] = [
        [plain, true, true], [recordOf(types, ["a", plain], ["b", plain]), true, true],
        [recordOf(types, ["a", shared]), true, false], [recordOf(types, ["a", plain], ["b", maybe]), true, false],
        [recordOf(types, ["a", plain], ["b", recordOf(types, ["a", guard])]), false, false],
    ];
    for (const [type, explicit, implicit] of rows) {
        assert.equal(supportsCopy(types, type, explicitCopy, reports, site), explicit);
        assert.equal(supportsCopy(types, type, implicitCopy, reports, site), implicit);
    }
    // Each record names the one before it twice, so there are 2 ** 60 ways to the first.
    let deep = plain;
    for (let depth = 0; depth < 60; depth += 1) deep = recordOf(types, ["a", deep], ["b", deep]);
    assert.equal(supportsCopy(types, deep, implicitCopy, reports, site), true);
    const paths = types.layouts.expand(types, deep, reports, site);
    assert.ok(paths);
    assert.equal(rowCount(paths), 0);
});

test("a type argument reaches the fields of a record, and equal members of a union become one", () => {
    const { syntax, bindings, headers, reports } = resolved("function open<T>(x: T): T { return x; }");
    const owner = bindings.declarationAt(0), types = headers.editTypes(), site = syntax.span(bindings.definition(owner));
    const variable = types.resultType(headers.callableType(syntax, owner)), number = types.primitive(kindInt32), flag = types.primitive(kindBoolean);
    const open = recordOf(types, ["value", variable], ["flag", flag]), closed = recordOf(types, ["flag", flag], ["value", number]);
    const either = types.union(listOf(open, closed), reports, site);
    assert.ok(either);
    const substitution = new Substitutions(null), environment = substitution.bind(types, owner, listOf(number), reports, site);
    assert.ok(environment);
    for (const template of [open, either, closed]) {
        const image = substitution.project(types, environment, template, reports, site);
        assert.ok(image);
        assert.equal(image.position, closed.position);
    }
});

test("the loans of a record have one origin", () => {
    const { syntax, bindings, headers, reports } = resolved(`
        class View { value: borrow<int8, x>; constructor(x: int8) { this.value = x; } }
        function open(x: View): View { return x; }`);
    assert.equal(reports.errorCount(), 0);
    const types = headers.editTypes(), owner = bindings.declarationAt(bindings.count() - 1), site = syntax.span(bindings.definition(owner));
    const view = types.resultType(headers.callableType(syntax, owner)), number = types.primitive(kindInt32);
    const pair = recordOf(types, ["first", view], ["count", number], ["second", recordOf(types, ["inner", view])]);
    const paths = types.layouts.expand(types, pair, reports, site);
    assert.ok(paths);
    assert.equal(rowCount(paths), 1);
});
