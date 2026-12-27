import assert from "node:assert/strict";
import { test } from "node:test";
import { load, field, Program } from "../program/build.mjs";
import { run } from "../program/run.mjs";

test.before(load);

const refused = (program, message) => assert.throws(() => program.files(), { message: "JS_LIMIT " + message + " main:3" });

// A function that ends with this value.
function finish(code, name, from) {
    const out = code.output(code.types[from]);
    code.leave(out, from);
    return code.done(name, out);
}

test("a module imports its runtime files once, and only what it uses", async () => {
    const program = new Program(), { int32 } = program, plain = program.code(), given = plain.input(int32);
    finish(plain, "same", plain.copy(plain.temporary(int32), [given]));
    program.module("second");
    const adds = program.code(), n = adds.input(int32), twice = adds.compute(adds.temporary(int32), "Add", [n], [n]);
    finish(adds, "sum", adds.compute(adds.temporary(int32), "Multiply", [twice], [n]));
    const [first, second] = program.files();
    assert.deepEqual(program.runtime, ["fault.mjs"]);
    assert.doesNotMatch(first.text, /import/);
    assert.equal(second.text.match(/import .* from "\.\/runtime\/fault\.mjs";/g).length, 1);
    assert.equal(second.text.match(/const site = /g).length, 1);
});

test("a program without checks needs no runtime file", async () => {
    const program = new Program(), code = program.code();
    code.done("nothing");
    const { text } = await run(program);
    assert.deepEqual(program.runtime, []);
    assert.equal(text, "function nothing() {}\nexport { nothing };\n");
});

// Each of them puts a block into another one. The innermost one adds one to the variable.
const wraps = {
    branches: (code, inside, { truth }) => code.choose([truth], inside),
    alternatives: (code, inside, { truth }) => code.choose([truth], () => {}, inside),
    loops: (code, inside) => code.loop(mark => { inside(); code.break(mark); }),
    scopes: (code, inside) => code.scope(inside),
    handlers: (code, inside) => code.protect(inside, () => {}, null),
    finalizers: (code, inside) => code.protect(() => {}, null, inside),
};
function nested(wrap, depth) {
    const program = new Program(), { int32 } = program, code = program.code(), n = code.input(int32), truth = code.local(program.truth);
    code.compare(truth, "less", [n], wrap === wraps.alternatives ? 0 : 1000);
    const inside = left => left === 0 ? code.write([n], code.compute(code.temporary(int32), "Add", [n], 1)) : wrap(code, () => inside(left - 1), { truth });
    inside(depth - 1);
    finish(code, "count", code.copy(code.temporary(int32), [n]));
    return program;
}
// A part of a `try` is a block and a scope, and a `try` with a finalizer has a scope around it.
const blocks = { handlers: 2, finalizers: 3 };
for (const [name, wrap] of Object.entries(wraps)) test("384 blocks inside each other are written, and more are refused: " + name, async () => {
    const most = 1 + Math.floor(383 / (blocks[name] ?? 1)), { api } = await run(nested(wrap, most));
    assert.equal(api.count(4), 5);
    refused(nested(wrap, most + 1), "Statements are nested too deep");
});

// A closure in a closure, which all add to the same variable.
function closures(depth) {
    const program = new Program(), { int32 } = program, action = program.callable([]), sum = ["target", int32];
    let inner = null;
    for (let left = depth; left > 0; left -= 1) {
        const body = program.code(), it = body.captured(int32, "change");
        body.write([it, sum], body.compute(body.temporary(int32), "Add", [it, sum], 1));
        if (inner !== null) {
            const named = body.local(action);
            body.close(named, inner, [[body.loan([it, sum], int32), [it, sum]]]);
            body.callValue(named, []);
        }
        inner = body.doneClosure();
    }
    const code = program.code(), n = code.input(int32), named = code.local(action);
    code.close(named, inner, [[code.loan([n], int32), [n]]]);
    code.callValue(named, []);
    finish(code, "count", code.copy(code.temporary(int32), [n]));
    return program;
}
test("the body of a closure is inside the block that builds it", async () => {
    const { api } = await run(closures(383));
    assert.equal(api.count(4), 387);
    refused(closures(384), "Statements are nested too deep");
});

test("a class with 256 classes inside is copied and released, and one more is refused", async () => {
    const start = depth => {
        const program = new Program(), { int32 } = program, first = program.record("First", { number: int32 });
        const hook = program.code(), it = hook.input(first, "change"), place = [it, ["target", first], field(0, int32)];
        hook.write(place, hook.compute(hook.temporary(int32), "Add", [it, ["target", first], field(0, int32)], 1));
        program.cleanup(first, [], hook.done("end"));
        let type = first;
        for (let count = 1; count < depth; count += 1) {
            const outer = program.record("Outer" + count, { inside: type });
            program.cleanup(outer, [[0, type]]);
            type = outer;
        }
        return { program, type };
    };
    const copies = depth => {
        const { program, type } = start(depth), code = program.code(), it = code.input(type), both = program.record("Both", { left: type, right: type });
        const made = code.temporary(both), first = code.copy(code.temporary(type), [it]), second = code.move(code.temporary(type), [it]);
        code.begin(made);
        code.write([made, field(0, type)], first);
        code.write([made, field(1, type)], second);
        code.complete(made);
        finish(code, "twice", made);
        return program;
    };
    // The class with the hook has no release function of its own.
    const releases = depth => {
        const { program, type } = start(depth), code = program.code(), it = code.input(type);
        code.scope(() => code.end());
        code.facts({ exits: [[[code.last() - 1, "left", [{ place: [it], type }]]]] });
        code.done("drop");
        return program;
    };
    const wrap = depth => { const inner = { number: 1 }; let value = inner; for (let count = 1; count < depth; count += 1) value = { inside: value }; return { inner, value }; };
    const copied = await run(copies(256)), given = wrap(256), { left, right } = copied.api.twice(given.value);
    assert.deepEqual(left, right);
    assert.notEqual(left, right);
    refused(copies(257), "Types are nested too deep");
    const dropped = await run(releases(257)), whole = wrap(257);
    dropped.api.drop(whole.value);
    assert.equal(whole.inner.number, 2);
    refused(releases(258), "Types are nested too deep");
});

test("a constant with 256 others inside is written, and one more is refused", async () => {
    const start = (depth, shared) => {
        const program = new Program(), { int32 } = program;
        let type = int32, value = program.number(7);
        for (let count = 0; count < depth; count += 1) {
            type = program.record("Outer" + count, { inside: type });
            value = program.aggregate(type, [value]);
        }
        const code = program.code(), slot = code.temporary(type);
        if (shared) code.constant(slot, program.constant("table", type, value));
        else { const local = code.local(type); code.writeConstant([local], value); code.move(slot, [local]); }
        finish(code, "get", slot);
        return program;
    };
    const { text } = await run(start(256, false));
    assert.equal(text.match(/inside: /g).length, 256);
    for (const shared of [false, true]) refused(start(257, shared), "Constant is nested too deep");
});

test("a long expression gets names", async () => {
    const program = new Program(), { int32 } = program, next = program.callable([int32], int32), code = program.code(), step = code.input(next), n = code.input(int32);
    let value = code.copy(code.temporary(int32), [n]);
    for (let count = 0; count < 5000; count += 1) value = code.callValue(step, [value], code.temporary(int32));
    finish(code, "all", value);
    const { text, api } = await run(program);
    assert.equal(api.all(x => x + 1 | 0, 1), 5001);
    assert.match(text, /\$1\(\$1\(\$1\(/);
});

test("long expressions around closures in closures do not add up", async () => {
    // Each body is n => same(same(…(inner)…))(n), with 90 calls.
    const program = new Program(), { int32 } = program, next = program.callable([int32], int32), keeps = program.callable([next], next);
    const body = (code, same, n, inner) => {
        let made = code.close(code.temporary(next), inner, [[code.copy(code.temporary(keeps), [same]), [same]]]);
        for (let count = 0; count < 90; count += 1) made = code.callValue(same, [made], code.temporary(next));
        return code.callValue(made, [n], code.temporary(int32));
    };
    let inner = null;
    for (let left = 383; left > 0; left -= 1) {
        const code = program.code(), same = code.captured(keeps), n = code.input(int32), out = code.output(int32);
        const given = code.copy(code.temporary(int32), [n]);
        code.leave(out, inner === null ? given : body(code, same, given, inner));
        inner = code.doneClosure(out);
    }
    const code = program.code(), same = code.input(keeps), n = code.input(int32);
    finish(code, "all", body(code, same, code.copy(code.temporary(int32), [n]), inner));
    const { api } = await run(program);
    let calls = 0;
    assert.equal(api.all(value => { calls += 1; return value; }, 6), 6);
    assert.equal(calls, 383 * 90);
});
