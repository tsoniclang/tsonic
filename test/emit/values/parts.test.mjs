import assert from "node:assert/strict";
import { test } from "node:test";
import { load, arm, element, field, Program, shared, target } from "../../program/build.mjs";
import { evaluate } from "../../evaluate/evaluation.mjs";
import { random } from "../../program/source.mjs";
import { run } from "../../program/run.mjs";
import * as arrays from "../../../dist/runtime/array.mjs";
import * as bytes from "../../../dist/runtime/bytes.mjs";

test.before(load);

// Two classes with the field `age` at different positions. In a union with `text` beside them the members have no tag.
function people(more = []) {
    const program = new Program(), { int32, text } = program;
    const cat = program.record("Cat", { name: text, age: int32 }), person = program.record("Person", { age: int32, other: int32 });
    return { program, int32, cat, person, either: program.union(cat, person, ...more), age: shared("age", int32, [[cat, 1], [person, 0]]) };
}

// A program is used up when it is written, so the tag comes from another one.
function tagOfCat() { const { program, cat } = people(); return program.layout().tag(cat); }

test("a field that several members have is read by its name", async () => {
    const all = people(), { program, int32, either, age } = all;
    const code = program.code(), value = code.input(either, "read"), out = code.output(int32);
    code.leave(out, code.copy(code.temporary(int32), [value, target(either), age]));
    program.entry("age", code.done("age", out));
    const { api, text } = await run(program), tag = tagOfCat();
    assert.deepEqual([api.age({ tag, value: { name: "a", age: 3 } }), api.age({ tag: tag + 1, value: { age: 4, other: 5 } })], [3, 4]);
    assert.match(text, /return \S+\.value\.age;/);
});

test("a union without tags has the field itself", async () => {
    const program = new Program(), { int32, absence } = program, one = program.record("One", { x: int32 });
    const maybe = program.union(one, absence), code = program.code(), value = code.input(maybe, "change"), out = code.output(int32);
    code.writeConstant([value, target(maybe), shared("x", int32, [[one, 0]])], program.number(8));
    code.leave(out, code.copy(code.temporary(int32), [value, target(maybe), shared("x", int32, [[one, 0]])]));
    program.entry("set", code.done("set", out));
    const { api, text } = await run(program);
    const object = { x: 1 };
    assert.equal(api.set(object), 8);
    assert.equal(object.x, 8);
    assert.doesNotMatch(text, /value\.x\.value/);
});

test("a change through a loan of the field reaches the member, and a copy from before keeps its own", async () => {
    const all = people(), { program, int32, either, age } = all;
    const more = program.code(), number = more.input(int32, "change");
    more.write([number, target(int32)], more.compute(more.temporary(int32), "Add", [number, target(int32)], { constant: program.number(1) }));
    more.end();
    const grow = more.done("grow");
    const code = program.code(), value = code.input(either), out = code.output(int32), first = code.local(either), other = code.local(either);
    code.write([first], code.copy(code.temporary(either), [value]));
    code.write([other], code.copy(code.temporary(either), [first]));
    code.call(grow, [code.lend(code.temporary(int32, "change"), [first, age])]);
    code.writeConstant([other, age], program.number(50));
    const sum = code.compute(code.temporary(int32), "Multiply", [first, age], { constant: program.number(100) });
    code.leave(out, code.compute(code.temporary(int32), "Add", [sum], [other, age]));
    program.entry("both", code.done("both", out));
    const { api } = await run(program), given = { tag: tagOfCat(), value: { name: "a", age: 3 } };
    assert.equal(api.both(given), 450);
    assert.equal(given.value.age, 3);
});

// Elements 1, 2 and so on of an array or a list, which the program changes somewhere if `changes` is set.
function owned({ kind = "int32", grows = true, changes = false, count }) {
    const program = new Program(), { int32, uint32 } = program, item = program[kind], list = program.list(item), value = grows ? list : program.array(item, count);
    if (changes) for (const type of new Set([list, value])) {
        const code = program.code(), given = code.input(type, "change"), index = code.local(uint32);
        code.writeConstant([index], program.number(0, "uint32"));
        code.writeConstant([given, target(type), element(index, item)], program.number(9, kind));
        code.end();
        program.entry("touch" + type, code.done("touch" + type));
    }
    const numbers = Array.from({ length: count }, (_, at) => ({ constant: program.number(at + 1, kind) }));
    return { program, kind, grows, count, item, int32, uint32, list, value, maybe: grows ? program.union(item, program.absence) : item, numbers };
}

// The value of a slot as `int32`, with 100 for `null`.
function known(code, { program, kind, grows, item, int32 }, slot) {
    const name = code.local(int32), as = place => kind === "int32" ? code.copy(code.temporary(int32), place) : code.convert(code.temporary(int32), kind, "int32", place);
    if (!grows) code.write([name], as([slot]));
    else code.choose([code.testArm(code.temporary(program.truth), [slot], item)], () => code.write([name], as([slot, arm(item)])), () => code.writeConstant([name], program.number(100)));
    return name;
}

// The first elements of a list as `int32`, with 100 for each that is not there.
function first(code, { program, kind, item, int32, uint32 }, list, there, count) {
    return Array.from({ length: count }, (_, at) => {
        const name = code.local(int32), index = code.local(uint32);
        code.writeConstant([name], program.number(100));
        if (at >= there) return name;
        code.writeConstant([index], program.number(at, "uint32"));
        const place = [list, element(index, item)];
        code.write([name], kind === "int32" ? code.copy(code.temporary(int32), place) : code.convert(code.temporary(int32), kind, "int32", place));
        return name;
    });
}

test("an object gives its fields, and what is not used is not read", async () => {
    const program = new Program(), { int32 } = program, triple = program.record("Triple", { a: int32, b: int32, c: int32 });
    for (const [name, used] of [["one", [1]], ["two", [2, 0]], ["none", []]]) {
        const code = program.code(), value = code.input(triple), out = code.output(int32);
        const parts = code.unpack(code.move(code.temporary(triple), [value]), [0, 1, 2].map(() => code.temporary(int32)));
        const sum = code.local(int32);
        code.writeConstant([sum], program.number(0));
        for (const at of used) code.write([sum], code.compute(code.temporary(int32), "Add", [sum], [parts[at]]));
        code.leave(out, code.copy(code.temporary(int32), [sum]));
        program.entry(name, code.done(name, out));
    }
    const { api, text } = await run(program), value = { a: 1, b: 20, c: 300 };
    assert.deepEqual([api.one(value), api.two(value), api.none(value)], [20, 301, 0]);
    assert.equal(text.match(/\.b\b/g).length, 1);
});

const patterns = [[2, [0, 1]], [3, [0, 2]], [3, [1]], [1, []], [0, []]];
const forms = ["int32", "uint8"].flatMap(kind => [true, false].flatMap(grows => [true, false].map(changes => ({ kind, grows, changes }))));

test("names, a count, gaps and a rest are as in the evaluation", async () => {
    const seen = new Set();
    for (const form of forms) for (const count of [1, 3, 5]) for (const [width, named] of patterns) for (const rest of [true, false]) {
        // An array has all positions of the pattern. Only elements that owe something are kept without a name, and those are never packed.
        if (!form.grows && (count < width || !rest && count !== width)) continue;
        const all = owned({ ...form, count }), { program, int32, uint32, list, maybe } = all, result = program.array(int32, 12);
        const code = program.code(), out = code.output(result), length = form.grows ? code.temporary(uint32) : -1;
        const slots = named.map(position => [position, code.temporary(maybe)]);
        const skipped = form.kind === "int32" ? code.temporary(list) : -1, tail = rest ? code.temporary(list) : -1;
        code.unpackList(code.items(code.temporary(all.value), all.numbers), { width, named: slots, count: length, skipped, tail });
        const present = Array.from({ length: count }, (_, at) => at), gaps = present.filter(at => !named.includes(at) && (at < width || !rest)), behind = present.filter(at => at >= width);
        const parts = slots.map(([, slot]) => known(code, all, slot));
        if (form.grows) parts.push(code.convert(code.temporary(int32), "uint32", "int32", [length]));
        if (skipped !== -1) parts.push(...first(code, all, skipped, gaps.length, 4));
        if (rest) parts.push(...first(code, all, tail, behind.length, 5));
        while (parts.length < 12) parts.push(...first(code, all, tail, 0, 1));
        code.leave(out, code.items(code.temporary(result), parts.map(slot => code.copy(code.temporary(int32), [slot]))));
        const body = code.done("parts", out, result);
        program.entry("parts", body);
        const value = (positions, width) => Array.from({ length: width }, (_, at) => at < positions.length ? positions[at] + 1 : 100);
        const expected = [...named.map(at => at < count ? at + 1 : 100), ...form.grows ? [count] : [], ...skipped === -1 ? [] : value(gaps, 4), ...rest ? value(behind, 5) : []];
        const evaluated = evaluate(program, body), name = JSON.stringify({ ...form, count, width, named, rest });
        assert.equal(evaluated.outcome, "produced", name);
        assert.deepEqual(evaluated.value, [...expected, ...Array(12 - expected.length).fill(100)], name);
        const { api, text } = await run(program);
        for (let twice = 0; twice < 2; twice += 1) assert.deepEqual([...api.parts()], evaluated.value, name + text);
        for (const [call] of text.matchAll(/\b(?:splice|slice|dropBytes|makeBytes|gaps|leaveOut)(?=\()/g)) seen.add(call);
    }
    assert.deepEqual([...seen].sort(), ["dropBytes", "gaps", "leaveOut", "makeBytes", "slice", "splice"]);
});

test("the value is made before its parts are used, and a list lives on in its rest", async () => {
    const program = new Program(), { int32, uint32 } = program, list = program.list(int32), maybe = program.union(int32, program.absence);
    const next = program.external("next", "./log.mjs", [], int32);
    const code = program.code(), out = code.output(list), items = code.items(code.temporary(list), [1, 2, 3].map(() => code.callExternal(next, [], code.temporary(int32))));
    const name = code.temporary(maybe), tail = code.temporary(list), index = code.local(uint32);
    code.unpackList(items, { width: 1, named: [[0, name]], count: code.temporary(uint32), tail });
    code.writeConstant([index], program.number(1, "uint32"));
    code.write([tail, element(index, int32)], code.callExternal(next, [], code.temporary(int32)));
    code.leave(out, code.move(code.temporary(list), [tail]));
    program.entry("rest", code.done("rest", out, list));
    globalThis.partsLog = 0;
    const { api, text } = await run(program, { "log.mjs": "export const next = () => globalThis.partsLog += 1;" });
    assert.deepEqual(api.rest(), [2, 4]);
    assert.match(text, /splice\(0, 1\)/);
});
