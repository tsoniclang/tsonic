import assert from "node:assert/strict";
import { test } from "node:test";
import { load, field, Program, target } from "../../program/build.mjs";
import { build, finish, run, start } from "../../program/modules.mjs";

test.before(load);

test("an object whose fields are written in order is one literal", async () => {
    const { program, pixel, int32 } = start();
    const line = program.record("Line", { from: pixel, length: int32, to: pixel });
    const next = program.external("next", "./provided.mjs", [], int32);
    const code = program.code(), read = () => code.callExternal(next, [], code.temporary(int32));
    const made = code.local(line);
    code.begin(made);
    const from = build(code, code.temporary(pixel), [read(), read()]);
    code.write([made, field(0, pixel)], code.move(code.temporary(pixel), [from]));
    code.write([made, field(1, int32)], read());
    const to = build(code, code.temporary(pixel), [read(), read()]);
    code.write([made, field(2, pixel)], code.move(code.temporary(pixel), [to]));
    code.complete(made);
    finish(code, "make", line, code.move(code.temporary(line), [made]));
    const { text, api } = await run(program, "let count = 0; export function next() { return count += 1; }");
    assert.deepEqual(api.make(), { from: { red: 1, blue: 2 }, length: 3, to: { red: 4, blue: 5 } });
    assert.deepEqual(Object.keys(api.make()), ["from", "length", "to"]);
    assert.doesNotMatch(text, /void 0/);
    assert.doesNotMatch(text, /\w\.(red|from|length|to) =/);
});

test("a statement between the fields of a literal keeps their order", async () => {
    const { program, pixel, int32 } = start();
    const next = program.external("next", "./provided.mjs", [], int32);
    const code = program.code(), made = code.local(pixel);
    code.begin(made);
    code.write([made, field(0, int32)], code.callExternal(next, [], code.temporary(int32)));
    code.callExternal(next, []);
    code.write([made, field(1, int32)], code.compute(code.temporary(int32), "Add", [code.callExternal(next, [], code.temporary(int32))], 1));
    code.complete(made);
    finish(code, "make", pixel, code.move(code.temporary(pixel), [made]));
    const { text, api } = await run(program, "let count = 0; export function next() { return count += 1; }");
    assert.deepEqual(api.make(), { red: 1, blue: 4 });
    assert.doesNotMatch(text, /void 0/);
});

const separate = {
    "a field is read before the end": (code, made, a, b, int32) => {
        code.begin(made);
        code.write([made, field(0, int32)], a);
        code.write([made, field(1, int32)], code.compute(code.temporary(int32), "Add", [made, field(0, int32)], [b]));
        code.complete(made);
    },
    "a field is written twice": (code, made, a, b, int32) => {
        code.begin(made);
        code.write([made, field(0, int32)], b);
        code.write([made, field(0, int32)], a);
        code.write([made, field(1, int32)], code.compute(code.temporary(int32), "Add", [a], [b]));
        code.complete(made);
    },
    "the fields have another order": (code, made, a, b, int32) => {
        code.begin(made);
        code.write([made, field(1, int32)], code.compute(code.temporary(int32), "Add", [a], [b]));
        code.write([made, field(0, int32)], a);
        code.complete(made);
    },
    "a branch writes a field": (code, made, a, b, int32) => {
        code.begin(made);
        code.write([made, field(0, int32)], a);
        const less = code.compare(code.temporary(code.program.truth), "less", [a], [b]);
        code.choose([less], () => code.write([made, field(1, int32)], code.compute(code.temporary(int32), "Add", [a], [b])),
            () => code.write([made, field(1, int32)], a));
        code.complete(made);
    },
};
for (const [name, write] of Object.entries(separate)) test(`an object is written field by field if ${name}`, async () => {
    const { program, pixel, int32 } = start();
    const code = program.code(), a = code.input(int32), b = code.input(int32), made = code.local(pixel);
    write(code, made, a, b, int32);
    finish(code, "make", pixel, code.move(code.temporary(pixel), [made]));
    const { text, api } = await run(program);
    assert.deepEqual(api.make(2, 3), { red: 2, blue: 5 });
    assert.deepEqual(Object.keys(api.make(2, 3)), ["red", "blue"]);
    assert.match(text, /\{ red: void 0, blue: void 0 \}/);
});

// The call for the second field fails, and something is released.
const failures = [["needs a field of it", made => [made, 0], false, 0], ["needs something else", (made, other) => [other], false, 4],
    ["needs something else, in a `try` that ends before the object", (made, other) => [other], true, 0]];
for (const [name, owner, inside, parts] of failures) test("an object while a release " + name, () => {
    const { program, int32 } = start(), file = program.record("File", { handle: int32 }), pair = program.record("Pair", { file, size: int32 });
    const hook = program.code();
    hook.input(file, "change");
    program.cleanup(file, [], hook.done("close"));
    const next = program.external("next", "./provided.mjs", [], int32), code = program.code(), one = code.input(file), other = code.input(file);
    const made = code.local(pair), [slot, ...position] = owner(made, other), place = [slot, ...position.map(at => field(at, file))];
    const exits = [];
    const call = () => {
        const value = code.callExternal(next, [], code.temporary(int32));
        exits.push([code.last(), "failed", [{ place: inside ? [other] : place, type: file }]]);
        return value;
    };
    const write = () => {
        code.begin(made);
        if (inside) call();
        code.write([made, field(0, file)], code.move(code.temporary(file), [one]));
        code.write([made, field(1, int32)], call());
        code.complete(made);
    };
    code.scope(write);
    code.facts({ exits: [exits] });
    assert.equal(program.literals(code.done("make")), parts);
});

test("two branches can complete the same object", async () => {
    const { program, pixel, int32 } = start();
    const code = program.code(), a = code.input(int32), b = code.input(int32), made = code.local(pixel);
    code.begin(made);
    const side = (first, second) => () => {
        code.write([made, field(0, int32)], first);
        code.write([made, field(1, int32)], second);
        code.complete(made);
    };
    code.choose([code.compare(code.temporary(program.truth), "less", [a], [b])], side(a, b), side(b, a));
    finish(code, "sorted", pixel, code.move(code.temporary(pixel), [made]));
    const { api } = await run(program);
    assert.deepEqual([api.sorted(1, 2), api.sorted(5, 2)], [{ red: 1, blue: 2 }, { red: 2, blue: 5 }]);
});

test("a branch can leave before all fields are written", async () => {
    const { program, pixel, int32 } = start();
    const code = program.code(), a = code.input(int32), other = code.input(pixel), made = code.local(pixel), out = code.output(pixel);
    code.begin(made);
    code.write([made, field(0, int32)], a);
    const less = code.compare(code.temporary(program.truth), "less", [a], 3);
    code.choose([less], () => code.write([made, field(1, int32)], a), () => code.leave(out, code.move(code.temporary(pixel), [other])));
    code.complete(made);
    code.leave(out, code.move(code.temporary(pixel), [made]));
    code.done("make", out);
    const { text, api } = await run(program), given = { red: 9, blue: 9 };
    assert.deepEqual([api.make(1, given), api.make(3, given)], [{ red: 1, blue: 1 }, given]);
    assert.match(text, /void 0/);
});

test("two objects that are built at the same time are not mixed", async () => {
    const { program, pixel, int32 } = start();
    const pair = program.record("Pair", { a: pixel, b: pixel });
    const code = program.code(), inputs = [1, 2, 3, 4].map(() => code.input(int32)), a = code.local(pixel), b = code.local(pixel);
    code.begin(a);
    code.begin(b);
    code.write([a, field(0, int32)], inputs[0]);
    code.write([b, field(0, int32)], inputs[1]);
    code.write([a, field(1, int32)], inputs[2]);
    code.write([b, field(1, int32)], inputs[3]);
    code.complete(a);
    code.complete(b);
    const both = build(code, code.local(pair), [code.move(code.temporary(pixel), [a]), code.move(code.temporary(pixel), [b])]);
    finish(code, "make", pair, code.move(code.temporary(pair), [both]));
    const { api } = await run(program);
    assert.deepEqual(api.make(1, 2, 3, 4), { a: { red: 1, blue: 3 }, b: { red: 2, blue: 4 } });
});

// The body of a constructor: it builds its result and ends with a return.
const constructors = {
    "all fields in order": [(code, made, a, b, int32) => {
        code.write([made, field(0, int32)], a);
        code.write([made, field(1, int32)], code.compute(code.temporary(int32), "Add", [a], [b]));
        code.end();
    }, [2, 5], /return \{ red: \S+, blue: /],
    "each field in a scope of its own": [(code, made, a, b, int32) => {
        code.scope(() => code.write([made, field(0, int32)], a));
        code.scope(() => code.write([made, field(1, int32)], code.compute(code.temporary(int32), "Add", [a], [b])));
        code.scope(() => code.end());
    }, [2, 5], /return \{ red: \S+, blue: /],
    "the last field in a finalizer": [(code, made, a, b, int32) => {
        code.write([made, field(0, int32)], a);
        code.protect(() => code.end(), undefined, () => code.write([made, field(1, int32)], b));
    }, [2, 3], /void 0/],
    "a field that a finalizer writes again": [(code, made, a, b, int32) => {
        code.protect(() => {
            code.begin(made);
            code.write([made, field(0, int32)], a);
            code.write([made, field(1, int32)], a);
            code.end();
        }, undefined, () => code.write([made, field(1, int32)], b));
    }, [2, 3], /void 0/, true],
    "a return before a field is written again": [(code, made, a, b, int32) => {
        code.write([made, field(0, int32)], a);
        code.write([made, field(1, int32)], a);
        code.choose([code.compare(code.temporary(code.program.truth), "less", [b], [a])], () => code.end(), () => {});
        code.write([made, field(1, int32)], b);
        code.end();
    }, [2, 3], /void 0/],
};
for (const [name, [write, [red, blue], shape, begins]] of Object.entries(constructors)) test("a constructor with " + name, async () => {
    const { program, pixel, int32 } = start();
    const code = program.code(), a = code.input(int32), b = code.input(int32), made = code.output(pixel);
    if (!begins) code.begin(made);
    write(code, made, a, b, int32);
    code.done("make", made);
    const { text, api } = await run(program);
    assert.deepEqual(api.make(2, 3), { red, blue });
    assert.deepEqual(Object.keys(api.make(2, 3)), ["red", "blue"]);
    assert.match(text, shape);
});

test("a constructor that releases a local before the return names its values first", async () => {
    const { program, pixel, int32 } = start(), file = program.record("File", { handle: int32 });
    const seen = program.external("seen", "./provided.mjs", [int32], program.nothing), hook = program.code(), it = hook.input(file, "change");
    hook.callExternal(seen, [hook.copy(hook.temporary(int32), [it, target(file), field(0, int32)])]);
    program.cleanup(file, [], hook.done("close"));
    const code = program.code(), one = code.input(file), made = code.output(pixel);
    code.begin(made);
    for (const position of [0, 1]) code.write([made, field(position, int32)], code.copy(code.temporary(int32), [one, field(0, int32)]));
    code.facts({ root: [[code.end(), "left", [{ place: [one], type: file }]]] });
    code.done("make", made);
    const { text, api } = await run(program, "export const all = []; export function seen(value) { all.push(value); }");
    const file1 = { handle: 4 };
    assert.deepEqual(api.make(file1), { red: 4, blue: 4 });
    assert.doesNotMatch(text, /void 0/);
});

test("an object without fields, and one that nothing uses", async () => {
    const { program, pixel, int32 } = start();
    const none = program.record("None", {}), code = program.code(), red = code.input(int32);
    const empty = build(code, code.local(none), []);
    build(code, code.local(pixel), [red, red]);
    finish(code, "make", none, code.move(code.temporary(none), [empty]));
    assert.deepEqual((await run(program)).api.make(1), {});
});

// Arrays.

test("an array of bytes is a Uint8Array, any other one an ordinary array", async () => {
    const { program, pixel, int32 } = start();
    const { text: words, truth, absence, float64 } = program, code = program.code(), first = code.input(int32), word = code.input(words);
    const all = program.record("All", {
        numbers: program.array(int32, 2), names: program.array(words, 2), zeros: program.array(float64, 3), off: program.array(truth, 2),
        gone: program.array(program.union(pixel, absence), 2), none: program.array(words, 0), nothing: program.array(int32, 0), bytes: program.array(program.uint8, 2),
    });
    const array = (type, elements) => code.items(code.temporary(type), elements);
    const parts = [array(program.array(int32, 2), [first, { constant: program.number(7) }]), array(program.array(words, 2), [word, { constant: program.textValue("b") }]),
        code.fill(code.temporary(program.array(float64, 3))), code.fill(code.temporary(program.array(truth, 2))),
        code.fill(code.temporary(program.array(program.union(pixel, absence), 2))), code.fill(code.temporary(program.array(words, 0))),
        array(program.array(int32, 0), []), array(program.array(program.uint8, 2), [{ constant: program.number(200, "uint8") }, { constant: program.number(0, "uint8") }])];
    finish(code, "make", all, code.move(code.temporary(all), [build(code, code.local(all), parts)]));
    const { api } = await run(program);
    assert.deepEqual(api.make(3, "a"), { numbers: [3, 7], names: ["a", "b"], zeros: [0, 0, 0], off: [false, false],
        gone: [null, null], none: [], nothing: [], bytes: Uint8Array.of(200, 0) });
});

test("an array of a type without a zero value is not filled", () => {
    const { program } = start();
    const code = program.code(), row = program.array(program.text, 2);
    finish(code, "make", row, code.fill(code.temporary(row)));
    assert.throws(() => program.files(), /no zero value/);
});

// Unions.

test("a value that is written in a scope and used after it is a constant", async () => {
    const program = new Program(), { int32 } = program, code = program.code(), value = code.input(int32), local = code.local(int32);
    code.scope(() => code.write([local], code.compute(code.temporary(int32), "Add", [value], [value])));
    finish(code, "twice", int32, code.compute(code.temporary(int32), "Add", [local], [local]));
    const { api, text } = await run(program);
    assert.equal(api.twice(3), 12);
    assert.doesNotMatch(text, /let /);
});
