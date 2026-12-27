import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { emit } from "../../support/adapter.mjs";
import { load, field, target } from "../../program/build.mjs";
import { finish, run, start } from "../../program/modules.mjs";
import { compile, exercise, text } from "../../support/project.mjs";

test("an object that never changes is one constant of the module, any other is new at each use", async () => {
    await load();
    const { program, pixel, int32 } = start();
    const other = program.record("Other", { from: pixel, count: int32 });
    const small = program.aggregate(pixel, [program.number(1), program.number(-2)]);
    const values = { fixed: [pixel, small], changed: [other, program.aggregate(other, [small, program.number(3)])] };
    for (const [name, [type, constant]] of Object.entries(values)) {
        const code = program.code(), out = code.output(type);
        code.writeConstant([out], constant);
        code.end();
        code.done(name, out);
    }
    const code = program.code(), it = code.input(other, "change");
    code.write([it, target(other), field(1, int32)], code.compute(code.temporary(int32), "Add", 1, 1));
    code.done("change");
    const { text, api } = await run(program);
    assert.deepEqual([api.fixed(), api.changed()], [{ red: 1, blue: -2 }, { from: { red: 1, blue: -2 }, count: 3 }]);
    assert.equal(api.fixed(), api.fixed());
    assert.notEqual(api.changed(), api.changed());
    assert.match(text, /const constant = \{ red: 1, blue: -2 \};/);
});

test("constants of every kind", async () => {
    await load();
    const { program, pixel, int32 } = start();
    const { text: words, absence, float64, truth } = program;
    const wide = program.union(int32, float64, words, absence), plain = program.union(int32, words, absence), action = program.callable([int32], int32);
    const add = program.code(), a = add.input(int32);
    const callee = finish(add, "increment", int32, add.compute(add.temporary(int32), "Add", [a], 1));
    const outside = program.external("double", "./provided.mjs", [int32], int32);
    const row = program.array(int32, 3), one = program.number(1), word = program.textValue("a\"b\n");
    const all = program.record("All", { row, wide, word: wide, none: wide, plain, truth, call: action, other: action });
    const parts = [program.aggregate(row, [one, program.number(-1), one]), program.aggregate(wide, [one]), program.aggregate(wide, [word]),
        program.aggregate(wide, [program.absent()]), program.aggregate(plain, [one]), program.truthValue(true),
        program.functionValue(action, callee), program.externalValue(action, outside)];
    const constant = program.constant("table", all, program.aggregate(all, parts));
    const code = program.code();
    finish(code, "get", all, code.lend(code.temporary(all, "read"), code.constantPlace(constant, all), "read"), "read");
    const arrow = program.code();
    finish(arrow, "apply", int32, arrow.callConstant(parts[6], [{ constant: one }], arrow.temporary(int32)));
    const { text, api } = await run(program, "export function double(value) { return value * 2; }"), it = api.get();
    assert.deepEqual([it.row, it.wide.value, it.word.value, it.none, it.plain, it.truth], [[1, -1, 1], 1, "a\"b\n", null, 1, true]);
    assert.notEqual(it.wide.tag, it.word.tag);
    assert.deepEqual([it.call(4), it.other(4), api.apply()], [5, 8, 2]);
    assert.equal(api.get(), it);
    assert.match(text, /const table = \{/);
});

test("an array that is mostly zero is written with its changes only", async () => {
    await load();
    const { program, int32 } = start();
    const { text: words, absence, truth } = program, optional = program.union(words, absence);
    const big = program.array(int32, 100000), flags = program.array(truth, 40), names = program.array(optional, 40);
    const constants = {
        zeros: [big, program.filled(big, {})], numbers: [big, program.filled(big, { 5: program.number(1), 99999: program.number(-2) })],
        flags: [flags, program.filled(flags, { 39: program.truthValue(true) })],
        names: [names, program.filled(names, { 3: program.aggregate(optional, [program.textValue("three")]) })],
    };
    for (const [name, [type, value]] of Object.entries(constants)) {
        const table = program.constant(name, type, value), code = program.code();
        finish(code, name + "Of", type, code.lend(code.temporary(type, "read"), code.constantPlace(table, type), "read"), "read");
    }
    const { text, api } = await run(program);
    const expected = (length, zero, changes) => Object.assign(Array(length).fill(zero), changes);
    assert.deepEqual(api.zerosOf(), expected(100000, 0, {}));
    assert.deepEqual(api.numbersOf(), expected(100000, 0, { 5: 1, 99999: -2 }));
    assert.deepEqual(api.flagsOf(), expected(40, false, { 39: true }));
    assert.deepEqual(api.namesOf(), expected(40, null, { 3: "three" }));
    assert.match(text, /change\(new Array\(100000\)\.fill\(0\), \[5, 99999\], \[1, -2\]\)/);
    assert.ok(text.length < 2000);
});

test("a module imports functions and constants of another one", async () => {
    await load();
    const { program, int32 } = start();
    const base = program.constant("base", int32, program.number(5)), code = program.code();
    const get = finish(code, "get", int32, code.constant(code.temporary(int32), base));
    program.module("second");
    const other = program.code();
    const sum = other.compute(other.temporary(int32), "Add", [other.call(get, [], other.temporary(int32))], [other.constant(other.temporary(int32), base)]);
    const twice = finish(other, "get", int32, sum);
    const third = program.code();
    finish(third, "last", int32, third.call(twice, [], third.temporary(int32)));
    const { texts, place } = await run(program), api = await import(place + "/module1.mjs");
    assert.deepEqual([api.get(), api.last()], [10, 10]);
    assert.match(texts[1], /import \{ .*base.* \} from "\.\/module0\.mjs";/);
});

// Calls and loans.

test("a constant without parts is written in place, and a name of the module needs no second one", async () => {
    await load();
    const { program, int32 } = start();
    const either = program.union(int32, program.text), base = program.constant("base", int32, program.number(5));
    const plain = program.code(), out = plain.output(either);
    plain.writeConstant([out], program.aggregate(either, [program.number(7)]));
    plain.end();
    plain.done("plain", out);
    const take = program.external("take", "./provided.mjs", [int32, int32], int32), code = program.code(), a = code.input(int32);
    const inputs = [code.constant(code.temporary(int32), base), code.compute(code.temporary(int32), "Add", [a], 1)];
    finish(code, "sum", int32, code.callExternal(take, inputs, code.temporary(int32)));
    const { text, api } = await run(program, "export function take(left, right) { return left + right; }");
    assert.deepEqual([api.plain(), api.sum(2)], [7, 8]);
    assert.match(text, /return 7;/);
    assert.match(text, /return take\(base, \$\d+\);/);
});

test("a constant of a class has the name of the class in front", () => {
    const output = compile({
        "sizes.ts": `
            export class Packet { static readonly size: int32 = 4; private static readonly half: int32 = Packet.size / 2; static middle(): int32 { return Packet.half; } }
            export class Box<T> { static readonly size: int32 = 8; static readonly names: string[2] = ["a", "b"]; value: T; constructor(value: owned<T>) { this.value = move(value); } }
        `,
        "main.ts": `
            import { Box, Packet } from "./sizes.ts";
            const size: int32 = 1;
            class Limits { static readonly names: string[2] = ["c", "d"]; }
            export function sum(): int32 { return size + Packet.size + Packet.middle() + Box.size; }
            export function name(at: uint32): string { return Box.names[at] + Limits.names[at]; }
        `,
    }, { names: ["sum", "name"] });
    exercise(output, `assert.equal(api.sum(), 15); assert.equal(api.name(1), "bd");`);
    const all = output.modules.map(file => text(output, file)).join("");
    assert.match(all, /const Limits_names = /);
    assert.match(all, /const Box_names = /);
});

test("choices of constants survive another call and a wait", async context => {
    const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
    const { compiler } = await import(new URL("current.mjs", cases));
    const { compareConstants } = await import(new URL("generated/constants.mjs", cases));
    context.diagnostic(JSON.stringify(await compareConstants(compiler(api, emit))));
});

test("a filled array and a callable keep their distinct arms when a constant is returned directly", async () => {
    await load();
    const { program, int32 } = start(), call = program.callable([int32], int32);
    const plus = program.code(), input = plus.input(int32);
    const callee = finish(plus, "plus", int32, plus.compute(plus.temporary(int32), "Add", [input], 3));
    const array = program.array(int32, 8), other = program.array(int32, 2);
    const either = program.union(array, other, call), values = program.filled(array, { 5: program.number(7) });
    for (const [name, type, value] of [
        ["direct", array, values],
        ["numbers", either, program.aggregate(either, [values])],
        ["action", either, program.aggregate(either, [program.functionValue(call, callee)])],
    ]) {
        const code = program.code(), out = code.output(type);
        code.writeConstant([out], value);
        code.end();
        code.done(name, out);
    }
    const blank = program.code(), empty = program.array(program.absence, 3);
    finish(blank, "empty", empty, blank.fill(blank.temporary(empty)));
    const { api } = await run(program);
    assert.deepEqual(api.empty(), [null, null, null]);
    assert.deepEqual(api.direct(), [0, 0, 0, 0, 0, 7, 0, 0]);
    assert.equal(api.direct(), api.direct());
    assert.deepEqual(api.numbers().value, api.direct());
    assert.notEqual(api.action().tag, api.numbers().tag);
    assert.equal(api.action().value(4), 7);
});

test("an unused loan from either of two places does not consume either input", async () => {
    await load();
    for (const content of ["read", "change"]) {
        const { program, int32 } = start(), code = program.code();
        const left = code.input(int32), right = code.input(int32), flag = code.input(program.truth);
        const slot = code.temporary(int32, content);
        code.choose([flag], () => code.lend(slot, [left], content), () => code.lend(slot, [right], content));
        finish(code, "sum", int32, code.compute(code.temporary(int32), "Add", [left], [right]));
        const { api } = await run(program);
        assert.deepEqual([api.sum(2, 3, true), api.sum(2, 3, false)], [5, 5]);
    }
});

test("an optional regular expression constant still tests the caller's text", () => {
    const source = `
        const pattern: RegExp | null = /a/;
        export function find(text: string): boolean { const p = pattern; return p !== null && p.test(text); }
    `;
    const output = compile({ "main.ts": source }, { names: ["find"] });
    exercise(output, 'assert.deepEqual([api.find("cat"), api.find("dog")], [true, false]);');
});
