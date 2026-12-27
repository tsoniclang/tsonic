import assert from "node:assert/strict";
import { test } from "node:test";
import { load, arm, element, field, Program, target } from "../../program/build.mjs";
import { build, finish, run, start } from "../../program/modules.mjs";

test.before(load);

test("a test of a place without arms is answered by its type", async () => {
    const program = new Program(), { int32, text: words, truth } = program;
    const next = program.external("next", "./provided.mjs", [], int32);
    for (const [name, arm] of [["same", int32], ["other", words]]) {
        const code = program.code(), value = code.input(int32);
        finish(code, name, truth, code.testArm(code.temporary(truth), [value], arm));
        const called = program.code();
        finish(called, name + "Call", truth, called.testArm(called.temporary(truth), [called.callExternal(next, [], called.temporary(int32))], arm));
    }
    const { api, place } = await run(program, "export const calls = []; export function next() { calls.push(1); return 4; }");
    assert.deepEqual([api.same(1), api.other(1), api.sameCall(), api.otherCall()], [true, false, true, false]);
    const { calls } = await import(place + "/provided.mjs");
    assert.equal(calls.length, 2);
});

test("a test that names no arm is false, and its value is still computed", async () => {
    const program = new Program(), { int32, text: words, truth } = program;
    const plain = program.union(int32, words), tagged = program.union(int32, program.record("Point", { x: int32 }), program.record("Size", { x: int32 }));
    for (const [name, type] of [["plain", plain], ["tagged", tagged]]) {
        const next = program.external(name + "Next", "./provided.mjs", [], type);
        const code = program.code(), value = code.input(type);
        finish(code, name, truth, code.testArm(code.temporary(truth), [value], null));
        const called = program.code();
        finish(called, name + "Call", truth, called.testArm(called.temporary(truth), [called.callExternal(next, [], called.temporary(type))], null));
    }
    const { api, place } = await run(program, "export const calls = []; export const plainNext = () => { calls.push(1); return 4; }, taggedNext = plainNext;");
    assert.deepEqual([api.plain(1), api.tagged(1), api.plainCall(), api.taggedCall()], [false, false, false, false]);
    const { calls } = await import(place + "/provided.mjs");
    assert.equal(calls.length, 2);
});

test("a value gets the tag of its arm, also from a union without tags", async () => {
    const { program, pixel, int32 } = start();
    const { text: words, absence, float64 } = program;
    const narrow = program.union(int32, words, absence), wide = program.union(int32, float64, words, absence), plain = program.union(pixel, absence);
    const convert = (name, from, to) => {
        const code = program.code(), value = code.input(from);
        finish(code, name, to, code.widen(code.temporary(to), from, value));
    };
    convert("whole", int32, wide);
    convert("word", words, wide);
    convert("each", narrow, wide);
    convert("same", pixel, plain);
    const { api } = await run(program), { tag } = api.whole(4);
    assert.deepEqual(api.whole(4), { tag, value: 4 });
    assert.deepEqual([api.each(4), api.each("a"), api.each(null)], [{ tag, value: 4 }, api.word("a"), null]);
    assert.equal(api.word("a").value, "a");
    assert.notEqual(api.word("a").tag, tag);
    const one = { red: 1, blue: 2 };
    assert.equal(api.same(one), one);
});

test("a union with tags is computed once if its value comes from a call", async () => {
    const { program, int32 } = start();
    const { text: words, float64 } = program, narrow = program.union(int32, words), wide = program.union(int32, float64, words);
    const next = program.external("next", "./provided.mjs", [], narrow), take = program.external("take", "./provided.mjs", [int32, wide], int32);
    const code = program.code(), first = program.external("first", "./provided.mjs", [], int32);
    const one = code.callExternal(first, [], code.temporary(int32));
    const all = code.widen(code.temporary(wide), narrow, code.callExternal(next, [], code.temporary(narrow)));
    finish(code, "make", int32, code.callExternal(take, [one, all], code.temporary(int32)));
    const { api } = await run(program, `let list = []; export function first() { list.push("first"); return 1; }
        export function next() { list.push("next"); return "a"; } export function take(one, all) { list.push(all.value); return list.join() === "first,next,a" ? 1 : 0; }`);
    assert.equal(api.make(), 1);
});

// Interfaces.

function shapes(program, change) {
    const { int32 } = program, seen = program.view();
    const kinds = ["Circle", "Square"].map((name, position) => {
        const type = program.record(name, { size: int32 }), code = program.code(), it = code.input(type, change ? "change" : "read"), by = code.input(int32);
        if (change) code.write([it, target(type), field(0, int32)], by);
        const sum = code.compute(code.temporary(int32), "Add", [it, target(type), field(0, int32)], position === 0 ? [by] : 100);
        return { type, member: finish(code, "draw", int32, sum) };
    });
    return { seen, kinds, deliveries: kinds.map(({ type, member }) => program.delivery(type, seen, [member])) };
}

test("a call through an interface finds the function in the table of the class", async () => {
    const program = new Program(), { int32 } = program, { seen, kinds, deliveries } = shapes(program, false);
    const callee = program.code(), it = callee.input(seen, "read"), by = callee.input(int32);
    const draw = finish(callee, "call", int32, callee.callMember(0, [it, by], callee.temporary(int32)));
    kinds.forEach(({ type }, position) => {
        const code = program.code(), one = code.input(type, "read"), by = code.input(int32);
        const shown = code.show(code.temporary(seen, "read"), deliveries[position], one, "read");
        finish(code, "show" + position, int32, code.call(draw, [shown, by], code.temporary(int32)));
    });
    const { text, api } = await run(program);
    assert.deepEqual([api.show0({ size: 3 }, 4), api.show1({ size: 3 }, 4)], [7, 103]);
    assert.match(text, /function Circle_view\(value\) \{\n    this\.value = value;\n\}/);
    assert.match(text, /Circle_view\.prototype = \{ draw: draw, release: null \};/);
    assert.match(text, /(\$?\w+)\.draw\(\1\.value, /);
});

test("R465: a call through an interface that no class has is emitted and never runs", async () => {
    const program = new Program(), { int32 } = program, seen = program.view();
    const code = program.code(), it = code.input(seen, "read"), by = code.input(int32);
    program.unimplemented(seen, code, int32);
    finish(code, "call", int32, code.callMember(0, [it, by], code.temporary(int32)));
    const { text, api } = await run(program);
    assert.equal(typeof api.call, "function");
    assert.match(text, /\.member_0\(/);
});

test("an interface value that a function returns is computed once", async () => {
    const program = new Program(), { int32 } = program, { seen, kinds, deliveries } = shapes(program, false), { type } = kinds[0];
    const next = program.external("next", "./provided.mjs", [], int32), make = program.code();
    const circle = build(make, make.local(type), [make.callExternal(next, [], make.temporary(int32))]);
    const shown = make.show(make.temporary(seen), deliveries[0], make.move(make.temporary(type), [circle]), "value");
    const made = finish(make, "make", seen, shown), code = program.code(), row = program.array(int32, 2);
    const parts = [code.callExternal(next, [], code.temporary(int32)),
        code.callMember(0, [code.call(made, [], code.temporary(seen)), { constant: program.number(100) }], code.temporary(int32))];
    finish(code, "all", row, code.items(code.temporary(row), parts));
    const { api } = await run(program, "let count = 0; export function next() { return count += 1; }");
    assert.deepEqual([...api.all()], [1, 102]);
    assert.deepEqual([...api.all()], [3, 104]);
});

test("the names in a table are different, and none is release", async () => {
    const program = new Program(), { int32 } = program, type = program.record("Lock", {}), seen = program.view();
    const members = ["release", "read", "read", "key"].map((name, position) => {
        const code = program.code();
        code.input(type, "read");
        return finish(code, name, int32, code.copy(code.temporary(int32), [code.compute(code.temporary(int32), "Add", position, 1)]));
    });
    const delivery = program.delivery(type, seen, members);
    const code = program.code(), it = code.input(type, "read");
    const shown = () => code.show(code.temporary(seen, "read"), delivery, it, "read");
    const parts = [0, 1, 2, 3].map(position => code.callMember(position, [shown()], code.temporary(int32)));
    const row = program.array(int32, 4);
    finish(code, "all", row, code.items(code.temporary(row), parts));
    const { text, api } = await run(program);
    assert.deepEqual([...api.all({})], [1, 2, 3, 4]);
    assert.match(text, /\{ release_1: release, read: read\w*, read_1: read\w*, key: key, release: null \}/);
});

test("an interface with a loan in a field replaces the right element or local", async () => {
    const { program, pixel, int32 } = start(), seen = program.view(), row = program.array(pixel, 2);
    const holder = program.record("PixelRef", { at: [pixel, "change"] });
    const member = program.code(), it = member.input(holder, "change"), from = member.input(pixel);
    member.write([it, target(holder), field(0, pixel), target(pixel)], from);
    const delivery = program.delivery(holder, seen, [member.done("replace")]);
    const code = program.code(), rows = code.input(row, "change"), at = code.input(int32), next = code.input(pixel);
    const replace = (place, value) => code.callMember(0, [code.through(seen, holder, delivery, code.loan(place, pixel)), value]);
    const own = code.copy(code.local(pixel), [rows, target(row), element(at, pixel)]);
    replace([rows, target(row), element(at, pixel)], code.copy(code.temporary(pixel), [next]));
    replace([own], next);
    finish(code, "change", pixel, code.move(code.temporary(pixel), [own]));
    const { text, api } = await run(program), added = { red: 9, blue: 9 };
    for (const index of [0, 1]) {
        const list = [{ red: 1, blue: 1 }, { red: 2, blue: 2 }], expected = structuredClone(list);
        expected[index] = added;
        assert.deepEqual(api.change(list, index, added), added);
        assert.deepEqual(list, expected);
    }
    assert.match(text, /\.at_key/);
    assert.doesNotMatch(text, /this\.key = key;/);
});

test("a new mutable interface from a class loan is invalid even without a replacing method", () => {
    const { program, pixel } = start(), seen = program.view(), code = program.code(), one = code.input(pixel, "change");
    code.show(code.temporary(seen, "change"), program.delivery(pixel, seen, []), one, "change");
    code.done("invalid");
    assert.throws(() => program.files(), /A loan of a class cannot be replaced through an interface/);
});

test("an interface that owns its value sees the value that replaces it", async () => {
    for (const several of [false, true]) {
        const { program, pixel, int32 } = start(), seen = program.view();
        const member = program.code(), it = member.input(pixel, "change"), from = member.input(pixel);
        member.write([it, target(pixel)], from);
        const replace = member.done("replace"), getter = program.code(), one = getter.input(pixel, "read");
        const delivery = program.delivery(pixel, seen, [replace, finish(getter, "red", int32, getter.copy(getter.temporary(int32), [one, target(pixel), field(0, int32)]))]);
        // The same table can be used for reading a borrowed object.
        const reader = program.code(), source = reader.input(pixel, "read");
        const borrowed = reader.show(reader.temporary(seen, "read"), delivery, source, "read");
        finish(reader, "read", int32, reader.callMember(1, [borrowed], reader.temporary(int32)));
        const code = program.code(), first = code.input(pixel), next = code.input(pixel);
        if (several) {
            // A second caller with another key.
            const other = program.code(), row = program.array(pixel, 1), rows = other.input(row, "change"), at = other.input(int32), given = other.input(pixel);
            other.call(replace, [other.loan([rows, target(row), element(at, pixel)], pixel), given]);
            other.done("other");
        }
        const shown = code.show(code.local(seen), delivery, first, "value");
        const red = () => code.callMember(1, [code.lend(code.temporary(seen, "read"), [shown], "read")], code.temporary(int32));
        const before = red();
        code.callMember(0, [code.loan([shown], seen), next]);
        finish(code, "run", int32, code.compute(code.temporary(int32), "Add", [red()], [before]));
        const { text, api } = await run(program);
        assert.equal(api.run({ red: 1, blue: 0 }, { red: 20, blue: 0 }), 21);
        assert.equal(api.read({ red: 17, blue: 0 }), 17);
        assert.match(text, /_view\(\[.*\]\)/);
        assert.doesNotMatch(text, /this\.key = key;/);
        if (several) {
            const list = [{ red: 1, blue: 0 }];
            api.other(list, 0, { red: 8, blue: 0 });
            assert.deepEqual(list, [{ red: 8, blue: 0 }]);
        }
    }
});

// Constants.

test("a write into the arm of a union without tags changes the variable", async () => {
    const program = new Program(), { int32, text } = program, choice = program.union(int32, text), code = program.code(), out = code.output(int32);
    const value = code.local(choice);
    code.write([value], code.widen(code.temporary(choice), int32, { constant: program.number(4) }));
    code.writeConstant([value, arm(int32)], program.number(7));
    code.leave(out, code.copy(code.temporary(int32), [value, arm(int32)]));
    program.entry("run", code.done("run", out));
    const { api } = await run(program);
    assert.equal(api.run(), 7);
});
