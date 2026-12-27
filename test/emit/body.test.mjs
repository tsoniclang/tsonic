import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { load, Program, target } from "../program/build.mjs";
import { random, run } from "../program/run.mjs";

test.before(load);

test("a temporary is written where it is used, and a returned value in the return", async () => {
    const program = new Program(), { int32 } = program;
    const code = program.code(), a = code.input(int32), b = code.input(int32), out = code.output(int32);
    const sum = code.compute(code.temporary(int32), "Add", [a], [b]);
    code.leave(out, sum);
    code.done("add", out);
    const { text, api } = await run(program);
    assert.equal(api.add(2, 3), 5);
    assert.throws(() => api.add(2147483647, 1), error => error instanceof Error && error.name === "Error" && error.category === "Overflow");
    assert.doesNotMatch(text, /let /);
});

test("a branch with values is an expression, and one with checks is a statement", async () => {
    const program = new Program(), { int32, truth } = program;
    for (const checked of [false, true]) {
        const code = program.code(), a = code.input(int32), b = code.input(int32), out = code.output(int32);
        const less = code.compare(code.temporary(truth), "less", [a], [b]), chosen = code.temporary(int32);
        const side = value => () => code.write([chosen], checked ? code.compute(code.temporary(int32), "Add", [value], 1) : code.copy(code.temporary(int32), [value]));
        code.choose([less], side(a), side(b));
        code.leave(out, chosen);
        code.done(checked ? "after" : "least", out);
    }
    const { text, api } = await run(program);
    assert.deepEqual([api.least(1, 2), api.least(5, 2), api.after(1, 2), api.after(5, 2)], [1, 2, 2, 3]);
    assert.match(text, /return \$1 < \$2 \? \$1 : \$2;/);
});

test("a loop leaves by its head, and a step with a check follows the body", async () => {
    const program = new Program(), { int32, truth } = program;
    const code = program.code(), count = code.input(int32), out = code.output(int32), i = code.local(int32), sum = code.local(int32);
    code.copy(i, [count]);
    code.compute(i, "Subtract", [count], [count]);
    code.compute(sum, "Subtract", [count], [count]);
    code.loop(mark => {
        code.choose([code.compare(code.temporary(truth), "less", [i], [count])], () => {}, () => code.break(mark));
        code.choose([code.compare(code.temporary(truth), "equal", [i], 2)], () => code.continue(mark));
        code.write([sum], code.compute(code.temporary(int32), "Add", [sum], [i]));
    }, () => code.write([i], code.compute(code.temporary(int32), "Add", [i], 1)));
    code.leave(out, code.copy(code.temporary(int32), [sum]));
    code.done("sum", out);
    const { text, api } = await run(program);
    assert.equal(api.sum(5), 0 + 1 + 3 + 4);
    assert.match(text, /while \(\$\d+ < \$1\) \{/);
});

test("a write through a loan with a key changes the storage of the caller", async () => {
    const program = new Program(), { int32 } = program;
    const code = program.code(), it = code.input(int32, "change"), from = code.input(int32);
    code.write([it, target(int32)], from);
    program.entry("set", code.done("set"));
    const { api } = await run(program), pixel = { red: 1 };
    api.set(pixel, "red", 7);
    assert.equal(pixel.red, 7);
});

test("a copy is independent if the original can change", async () => {
    const program = new Program(), { int32 } = program;
    const pixel = program.record("Pixel", { red: int32 }), line = program.record("Line", { from: pixel, to: pixel });
    const code = program.code(), it = code.input(line, "read"), out = code.output(line);
    code.leave(out, code.copy(code.temporary(line), [it, target(line)]));
    program.entry("clone", code.done("clone", out));
    const { api } = await run(program), old = { from: { red: 1 }, to: { red: 2 } }, next = api.clone(old);
    assert.deepEqual(next, old);
    next.from.red = 9;
    assert.equal(old.from.red, 1);
});

test("the test of an arm fits the form of the union", async () => {
    const program = new Program(), { int32, truth, text, absence, float64 } = program;
    const pixel = program.record("Pixel", { red: int32 });
    const cases = [["number", int32, [int32, text, absence], [[3, true], ["a", false], [null, false]]],
        ["object", pixel, [pixel, text, absence], [[{ red: 1 }, true], [null, false], ["a", false]]],
        ["there", pixel, [pixel, absence], [[{ red: 1 }, true], [null, false]]],
        ["none", absence, [pixel, absence], [[{ red: 1 }, false], [null, true]]]];
    for (const [name, wanted, arms] of cases) {
        const union = program.union(...arms), code = program.code(), it = code.input(union, "read"), out = code.output(truth);
        code.leave(out, code.testArm(code.temporary(truth), [it, target(union)], wanted));
        code.done(name, out);
    }
    const { api } = await run(program);
    for (const [name, , , samples] of cases) for (const [value, wanted] of samples) assert.equal(api[name](value), wanted, name);
});

class Left { constructor(kind, mark, value) { this.kind = kind; this.mark = mark; this.value = value; } }

function randomStep(state, action) { state.list.push(action); }

function randomOperand(state) {
    return state.pick(4) === 0 ? state.pick(9) : [state.locals[state.pick(state.locals.length)]];
}

function randomValue(slots, place) { return typeof place === "number" ? place : slots[place[0]]; }

function randomGather(state, write) {
    const outside = state.list;
    state.list = [];
    write();
    const inside = state.list;
    state.list = outside;
    return inside;
}

function randomComputed(state, name, left, right) {
    const result = state.code.compute(state.code.temporary(state.int32), name, left, right);
    randomStep(state, slots => {
        const [a, b] = [randomValue(slots, left), randomValue(slots, right)].map(BigInt);
        const exact = name === "Add" ? a + b : name === "Subtract" ? a - b : a * b;
        if (exact !== BigInt.asIntN(32, exact)) throw new RangeError(name);
        slots[result] = Number(exact);
    });
    return result;
}

function randomExpression(state, depth) {
    if (depth === 0 || state.pick(4) === 0) {
        const from = [state.locals[state.pick(state.locals.length)]], result = state.code.copy(state.code.temporary(state.int32), from);
        randomStep(state, slots => { slots[result] = slots[from[0]]; });
        return result;
    }
    if (state.pick(5) === 0) {
        const test = randomCondition(state), result = state.code.temporary(state.int32);
        const side = () => { const from = randomExpression(state, depth - 1); state.code.write([result], from); randomStep(state, slots => { slots[result] = slots[from]; }); };
        let yes, no;
        state.code.choose([test], () => { yes = randomGather(state, side); }, () => { no = randomGather(state, side); });
        randomStep(state, slots => execute(slots[test] ? yes : no, slots));
        return result;
    }
    const left = randomExpression(state, depth - 1), right = state.pick(2) ? [randomExpression(state, depth - 1)] : randomOperand(state);
    return randomComputed(state, ["Add", "Subtract", "Multiply"][state.pick(3)], [left], right);
}

function randomCondition(state) {
    const left = randomOperand(state), right = randomOperand(state), name = state.pick(2) ? "less" : "equal", result = state.code.compare(state.code.temporary(state.truth), name, left, right);
    randomStep(state, slots => { const [a, b] = [randomValue(slots, left), randomValue(slots, right)]; slots[result] = name === "less" ? a < b : a === b; });
    if (state.pick(3)) return result;
    const other = state.code.negate(state.code.temporary(state.truth), [result]);
    randomStep(state, slots => { slots[other] = !slots[result]; });
    return other;
}

function randomStore(state, local) {
    const from = randomExpression(state, 3);
    state.code.write([local], from);
    randomStep(state, slots => { slots[local] = slots[from]; });
}

function randomStatement(state, depth, loops) {
    const kind = state.pick(depth === 0 ? 3 : 7);
    if (kind < 2) return randomStore(state, state.locals[state.pick(state.locals.length)]);
    if (kind === 2) {
        const local = state.code.local(state.int32);
        randomStore(state, local);
        state.locals.push(local);
        return;
    }
    if (kind < 5) {
        const test = randomCondition(state), last = state.pick(4), mark = loops[state.pick(loops.length)];
        let yes, no;
        state.code.choose([test], () => { yes = randomGather(state, () => { randomBlock(state, depth - 1, loops); if (last < 2) randomLeave(state, last, mark); }); },
            state.pick(2) ? () => { no = randomGather(state, () => randomBlock(state, depth - 1, loops)); } : () => { no = []; });
        randomStep(state, slots => execute(slots[test] ? yes : no, slots));
        return;
    }
    randomRepeat(state, depth, loops);
}

function randomLeave(state, kind, mark) {
    if (kind === 0 || mark === undefined) {
        const from = randomExpression(state, 1);
        state.code.leave(state.out, from);
        randomStep(state, slots => { throw new Left("return", null, slots[from]); });
    } else if (state.pick(2)) { state.code.break(mark); randomStep(state, () => { throw new Left("break", mark); }); }
    else { state.code.continue(mark); randomStep(state, () => { throw new Left("continue", mark); }); }
}

// Ends after a few rounds, because nothing else writes the counter.
function randomRepeat(state, depth, loops) {
    const rounds = state.code.local(state.int32), limit = state.pick(4), body = [], after = [];
    const zero = randomComputed(state, "Subtract", 1, 1);
    state.code.write([rounds], zero);
    randomStep(state, slots => { slots[rounds] = slots[zero]; });
    let loop;
    state.code.loop(mark => {
        loop = mark;
        body.push(...randomGather(state, () => {
            const test = state.code.compare(state.code.temporary(state.truth), "less", [rounds], limit);
            randomStep(state, slots => { slots[test] = slots[rounds] < limit; });
            state.code.choose([test], () => {}, () => state.code.break(mark));
            randomStep(state, slots => { if (!slots[test]) throw new Left("break", mark); });
            randomBlock(state, depth - 1, [...loops, mark]);
        }));
    }, () => {
        after.push(...randomGather(state, () => {
            const next = randomComputed(state, "Add", [rounds], 1);
            state.code.write([rounds], next);
            randomStep(state, slots => { slots[rounds] = slots[next]; });
            if (state.pick(3) === 0) randomStore(state, state.locals[state.pick(state.locals.length)]);
        }));
    });
    randomStep(state, slots => {
        for (;;) {
            try { execute(body, slots); } catch (left) {
                if (!(left instanceof Left) || left.mark !== loop) throw left;
                if (left.kind === "break") return;
            }
            execute(after, slots);
        }
    });
}

function randomBlock(state, depth, loops) {
    const known = state.locals.length;
    for (let count = 1 + state.pick(3); count > 0; count -= 1) randomStatement(state, depth, loops);
    state.locals.length = known;
}

// Writes a body and at the same time an interpreter of it: a list of steps on an array of slots.
function randomBody(program, code, seed) {
    const source = random(seed), pick = count => source.next().value % count;
    const { int32, truth } = program, locals = [], out = code.output(int32), first = [code.input(int32), code.input(int32)];
    const state = { code, pick, int32, truth, locals, out, list: [] };
    for (const input of first) {
        const local = code.local(int32);
        code.copy(local, [input]);
        randomStep(state, slots => { slots[local] = slots[input]; });
        locals.push(local);
    }
    randomBlock(state, 3, []);
    randomLeave(state, 0);
    const main = state.list;
    return { out, interpret(a, b) {
        const slots = [];
        slots[first[0]] = a; slots[first[1]] = b;
        try { execute(main, slots); } catch (left) { if (left instanceof Left) return left.value; throw left; }
    } };
}

function execute(steps, slots) { for (const action of steps) action(slots); }

function outcome(action) {
    try { return String(action()); } catch (error) {
        if (error instanceof RangeError) return "fault " + error.message;
        if (error instanceof Error && error.name === "Error" && error.category === "Overflow") return "fault " + error.operation;
        throw error;
    }
}

test("random bodies do what an interpreter of their operations does", async () => {
    const program = new Program(), bodies = [];
    for (let seed = 1; seed <= 400; seed += 1) {
        const code = program.code(), body = randomBody(program, code, seed);
        code.done("run" + seed, body.out);
        bodies.push([seed, body]);
    }
    const { api } = await run(program), results = new Map();
    for (const [seed, body] of bodies) for (const inputs of [[0, 0], [1, 2], [-3, 5], [70000, 70000], [2147483647, -2147483648]]) {
        const wanted = outcome(() => body.interpret(...inputs));
        assert.equal(outcome(() => api["run" + seed](...inputs)), wanted, "seed " + seed + " with " + inputs);
        const kind = wanted.startsWith("fault") ? "fault" : "value";
        results.set(kind, (results.get(kind) ?? 0) + 1);
    }
    // Both kinds have to occur, or the test proves nothing.
    assert.ok(results.get("fault") > 100 && results.get("value") > 100, JSON.stringify([...results]));
});

test("an ignored map lookup still evaluates the key and a whole slice keeps the original range", async () => {
    const program = new Program(), { int32 } = program;
    const table = program.map(int32, int32), lookup = program.code(), items = lookup.input(table, "read");
    const key = program.external("key", "./key.mjs", [], int32);
    const next = lookup.callExternal(key, [], lookup.temporary(int32));
    lookup.builtIn("get", table, [items, next]);
    lookup.end();
    program.entry("probe", lookup.done("probe"));
    const part = program.slice(int32), whole = program.code(), input = whole.input(part, "read");
    const result = whole.builtIn("part", part, [input], whole.temporary(part, "read")), out = whole.output(part, "read");
    whole.leave(out, result);
    program.entry("whole", whole.done("whole", out, part, "read"));
    const { api, path } = await run(program, { "key.mjs": "export let calls = 0; export function key() { return ++calls; }" });
    const values = new Map([[1, 7]]);
    api.probe(values);
    api.probe(values);
    assert.equal((await import(new URL("key.mjs", pathToFileURL(path)))).calls, 2);
    assert.deepEqual([...values], [[1, 7]]);
    const view = { data: [1, 2, 3, 4], start: 1, count: 2 };
    assert.equal(api.whole(view), view);
});
