import assert from "node:assert/strict";
import { test } from "node:test";
import { load, element, field, target } from "../../program/build.mjs";
import { build, finish, run, setter, start } from "../../program/modules.mjs";

test.before(load);

test("a loan is passed as the object, as a base with a known key, or as both", async () => {
    const { program, pixel, int32 } = start(), row = program.array(int32, 3);
    const one = setter(program, pixel), many = setter(program);
    const code = program.code(), it = code.input(pixel), list = code.input(row, "change"), at = code.input(int32), value = code.input(int32);
    const next = build(code, code.local(pixel), [value, value]);
    code.call(one, [code.loan([it], pixel), code.move(code.temporary(pixel), [next])]);
    code.call(many, [code.loan([it, field(1, int32)], int32), at]);
    code.call(many, [code.loan([list, target(row), element(at, int32)], int32), value]);
    finish(code, "change", pixel, code.move(code.temporary(pixel), [it]));
    const { api } = await run(program), numbers = [0, 0, 0];
    assert.deepEqual(api.change({ red: 1, blue: 1 }, numbers, 2, 8), { red: 8, blue: 2 });
    assert.deepEqual([...numbers], [0, 0, 8]);
});

test("a returned loan brings its key back, also through functions, function values and interfaces", async () => {
    const { program, int32 } = start(), row = program.array(int32, 3), seen = program.view(), box = program.record("Box", { row });
    const set = setter(program), find = program.code(), list = find.input(row, "change"), at = find.input(int32);
    const inner = finish(find, "find", int32, find.loan([list, target(row), element(at, int32)], int32), "change");
    const pass = program.code(), through = pass.input(row, "change"), place = pass.input(int32);
    const again = pass.call(inner, [pass.loan([through, target(row)], row), place], pass.temporary(int32, "change"));
    const outer = finish(pass, "pass", int32, again, "change");
    const action = program.callable([[row, "change"], int32], int32, "change");
    const holder = program.record("RowRef", { row: [row, "change"] });
    const member = program.code(), self = member.input(holder, "change"), index = member.input(int32);
    const held = [self, target(holder), field(0, row), target(row), element(index, int32)];
    const shown = program.delivery(holder, seen, [finish(member, "at", int32, member.loan(held, int32), "change")]);
    const ways = {
        direct: (code, it) => code.call(outer, [code.loan([it, target(box), field(0, row)], row), { constant: program.number(1) }], code.temporary(int32, "change")),
        value: (code, it) => code.callConstant(program.functionValue(action, outer), [code.loan([it, target(box), field(0, row)], row), { constant: program.number(1) }],
            code.temporary(int32, "change")),
        member: (code, it) => code.callMember(0, [code.through(seen, holder, shown, code.loan([it, target(box), field(0, row)], row)), { constant: program.number(1) }],
            code.temporary(int32, "change")),
    };
    for (const [name, call] of Object.entries(ways)) {
        const code = program.code(), it = code.input(box, "change"), value = code.input(int32);
        code.call(set, [call(code, it), value]);
        const kept = code.local(int32, "change");
        code.write([kept], call(code, it));
        code.call(set, [code.loan([code.input(box, "change"), target(box), field(0, row), element(value, int32)], int32), { constant: program.number(4) }]);
        code.write([kept, target(int32)], code.compute(code.temporary(int32), "Add", [kept, target(int32)], 1));
        call(code, it);
        code.done(name);
    }
    const { text, api } = await run(program);
    assert.doesNotMatch(text, /^ {4}.*\)\[keys\[0\]\];$/m, "nothing reads through a loan that is not used");
    for (const name of Object.keys(ways)) {
        const one = { row: [0, 0, 0] }, other = { row: [0, 0, 0] };
        api[name](one, 2, other);
        assert.deepEqual([[...one.row], [...other.row]], [[0, 3, 0], [0, 0, 4]], name);
    }
});

test("a function of the platform gets a base and a key, and returns them the same way", async () => {
    const { program, pixel, int32 } = start();
    const change = program.external("change", "./provided.mjs", [[int32, "change"], int32]);
    const choose = program.external("choose", "./provided.mjs", [[pixel, "change"]], int32, "change");
    const code = program.code(), it = code.input(pixel);
    code.callExternal(change, [code.loan([it, field(1, int32)], int32), { constant: program.number(3) }]);
    code.callExternal(change, [code.callExternal(choose, [code.loan([it], pixel)], code.temporary(int32, "change")), { constant: program.number(4) }]);
    code.callExternal(choose, [code.loan([it], pixel)]);
    finish(code, "run", pixel, code.move(code.temporary(pixel), [it]));
    const { api } = await run(program, `export function change(base, key, value) { base[key] = value; }
        export function choose(base, key, out) {
            if (out.length !== 1) throw new Error("Expected one slot for the returned key");
            out[0] = "red";
            return base[key];
        }`);
    assert.deepEqual(api.run({ red: 0, blue: 0 }), { red: 4, blue: 3 });
});

test("a loan in a field keeps its key when the field is copied into a slot", async () => {
    const { program, pixel, int32 } = start(), set = setter(program);
    const cursor = program.record("Cursor", { at: [int32, "change"], other: int32 });
    const code = program.code(), it = code.input(pixel, "change"), count = code.input(int32);
    for (const [position, value] of [[0, 5], [1, 6]]) {
        const made = code.local(cursor);
        code.begin(made);
        code.write([made, field(0, int32)], code.loan([it, target(pixel), field(position, int32)], int32));
        code.write([made, field(1, int32)], count);
        code.complete(made);
        code.call(set, [code.loan([made, field(0, int32), target(int32)], int32), { constant: program.number(value) }]);
        code.call(set, [code.move(code.temporary(int32, "change"), [made, field(0, int32)]), code.compute(code.temporary(int32), "Add", [it, target(pixel), field(position, int32)], 10)]);
    }
    code.done("run");
    const { text, api } = await run(program), one = { red: 0, blue: 0 };
    api.run(one, 1);
    assert.deepEqual(one, { red: 15, blue: 16 });
    assert.doesNotMatch(text, /void 0/);
});

// Resources.

test("shared owners, atomic values and errors use the runtime", async () => {
    const { program, pixel, int32 } = start();
    const { int64, uint8, truth, text: words } = program, shared = program.shared(pixel), weak = program.weak(pixel);
    const code = program.code(), one = code.input(pixel);
    const owner = code.builtIn("shared", shared, [one], code.local(shared));
    const watcher = code.builtIn("weaken", shared, [code.lend(code.temporary(shared, "read"), [owner], "read")], code.temporary(weak));
    const again = code.builtIn("upgrade", weak, [watcher], code.temporary(program.union(shared, program.absence)));
    finish(code, "share", program.union(shared, program.absence), again);
    const cells = { int32, int64, uint8, truth };
    for (const [name, type] of Object.entries(cells)) {
        const cell = program.atomic(type), code = program.code(), first = code.input(type), next = code.input(type);
        const both = program.record("Both" + name, { old: type, now: type });
        const made = code.builtIn("atomic", cell, [first], code.local(cell)), at = () => code.lend(code.temporary(cell, "read"), [made], "read");
        const old = code.builtIn("load", cell, [at()], code.temporary(type));
        code.builtIn("store", cell, [at(), next]);
        const now = code.builtIn("load", cell, [at()], code.temporary(type));
        finish(code, name, both, code.move(code.temporary(both), [build(code, code.local(both), [old, now])]));
    }
    const failure = program.failure(), thrown = program.code(), message = thrown.input(words);
    finish(thrown, "failure", failure, thrown.builtIn("error", failure, [message], thrown.temporary(failure)));
    const { api } = await run(program), value = { red: 1, blue: 2 }, handle = api.share(value);
    assert.equal(handle.value, value);
    assert.equal(handle.owners, 2);
    assert.deepEqual([api.int32(-1, 5), api.int64(-1n, 1n << 62n), api.uint8(255, 0), api.truth(true, false), api.truth(false, true)],
        [{ old: -1, now: 5 }, { old: -1n, now: 1n << 62n }, { old: 255, now: 0 }, { old: true, now: false }, { old: false, now: true }]);
    assert.ok(api.failure("no") instanceof Error);
    assert.equal(api.failure("no").message, "no");
});

test("a value comes back from shared memory as it was", async () => {
    const { program, pixel, int32 } = start();
    const { int64, uint8, float64, truth, absence } = program, other = program.record("Other", { red: int32 });
    const choice = program.union(pixel, other, truth, absence), either = program.union(int32, absence), none = program.array(int32, 0);
    const all = program.record("All", { small: uint8, wide: int64, whole: int32, real: float64, yes: truth, gone: absence, numbers: program.array(uint8, 3),
        pixels: program.array(pixel, 2), choice, either, other: choice, last: choice, none, fixed: program.array(either, 2) });
    for (const [name, type] of Object.entries({ all, int32, truth, choice })) {
        const mutex = program.mutex(type), guard = program.guard(type), code = program.code(), first = code.input(type);
        const made = code.builtIn("mutex", mutex, [first], code.local(mutex));
        const held = code.builtIn("lock", mutex, [code.lend(code.temporary(mutex, "read"), [made], "read")], code.temporary(guard));
        finish(code, name, guard, held);
        const take = program.code();
        take.input(mutex, "read");
        take.done(name + "Taken");
    }
    program.forWorker();
    const values = { small: 200, wide: -(1n << 60n), whole: -7, real: 0.1, yes: true, gone: null, numbers: Uint8Array.of(1, 2, 255),
        pixels: [{ red: 1, blue: -2 }, { red: 3, blue: 4 }], either: 9, none: [], fixed: [null, 5] };
    // The tags are known from the output, because `widen` writes them.
    for (const [name, type] of Object.entries({ pixel, other, truth, absence })) {
        const code = program.code(), value = code.input(type);
        finish(code, name + "Choice", choice, code.widen(code.temporary(choice), type, value));
    }
    const { text, place } = await run(program), { Worker } = await import("node:worker_threads");
    const source = `import { parentPort, workerData } from "node:worker_threads"; import * as api from "file://${place}/module0.mjs";
        const value = { ...workerData, choice: api.pixelChoice({ red: 5, blue: 6 }), other: api.otherChoice({ red: 7 }), last: api.absenceChoice(null) };
        const back = api.all(value).value;
        parentPort.postMessage({ value, back, keys: Object.keys(back), whole: [api.int32(-3).value, api.truth(true).value, api.truth(false).value],
            arms: [api.choice(api.truthChoice(true)).value, api.choice(null).value, api.truthChoice(true)] });`;
    const worker = new Worker(new URL("data:text/javascript," + encodeURIComponent(source)), { workerData: values });
    const { value, back, keys, whole, arms } = await new Promise((done, failed) => worker.once("message", done).once("error", failed));
    assert.deepEqual(back, value);
    assert.equal(back.last, null);
    assert.deepEqual(keys, ["small", "wide", "whole", "real", "yes", "gone", "numbers", "pixels", "choice", "either", "other", "last", "none", "fixed"]);
    assert.deepEqual(whole, [-3, true, false]);
    assert.deepEqual(arms.slice(0, 2), [arms[2], null]);
    assert.match(text, /"Lock", site, 3, 7\)/);
});

test("a loan that comes from two fields has the key of the one it comes from", async () => {
    const { program, pixel, int32 } = start(), set = setter(program);
    const cursor = program.record("Cursor", { first: [int32, "change"], second: [int32, "change"], third: int32 });
    const body = program.code(), at = body.input(pixel, "change"), next = body.input(int32), count = body.input(int32), slot = body.local(cursor), both = body.local(int32, "change");
    const loan = position => body.loan([at, target(pixel), field(position, int32)], int32);
    body.begin(slot);
    body.write([slot, field(0, int32)], loan(0));
    body.write([slot, field(1, int32)], loan(1));
    body.write([slot, field(2, int32)], count);
    body.complete(slot);
    for (const position of [0, 1]) {
        body.move(both, [slot, field(position, int32)]);
        body.call(set, [body.loan([both, target(int32)], int32), body.compute(body.temporary(int32), "Add", [next], position)]);
    }
    const direct = body.move(body.local(int32, "change"), [slot, field(0, int32)]);
    const sum = body.compute(body.temporary(int32), "Add", [direct, target(int32)], [direct, target(int32)]);
    finish(body, "run", int32, sum);
    const { api } = await run(program), one = { red: 0, blue: 0 };
    assert.equal(api.run(one, 5, 0), 10);
    assert.deepEqual(one, { red: 5, blue: 6 });
});
