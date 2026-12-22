import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";
import { build, describe, each, generate, repair } from "./bodies.mjs";
import { owners, TooMany } from "./owners.mjs";

const most = 0xffff_ffff;
const text = " ".repeat(20000);
let client, known;
before(async () => {
    client = await compileClient("test/verify/client.tsonic.ts");
    known = describe(client);
});

// Instances are { fails, completes }. A body that throws makes one fail.
function effectsOf(instances) {
    const summaries = client.createSummaries();
    for (const { completes } of instances) client.declare(summaries, completes);
    instances.forEach(({ fails }, instance) => {
        const operations = [{ kind: "set", to: 0 }];
        if (fails) operations.push({ kind: "throw", error: 0 });
        assert.equal(client.scanBody(summaries, instance, build(client, known, { slots: [{ kind: "temporary" }], operations }), known), true);
    });
    return client.solveAll(summaries);
}

// An operation is its number, the closing brace of a scope is `}` and its operation, a slot is `s`, and field 1 of type 4 is `t4.1`.
function label(position) {
    if (position === most) return "nowhere";
    if (position < 5000) return String(position);
    if (position < 10000) return "}" + (position - 5000);
    if (position < 15000) return "s" + (position - 10000);
    return "t" + Math.floor((position - 15000) / 20) + "." + (position - 15000) % 20;
}

function check(body, instances = [], work = most) {
    const answer = client.check(build(client, known, body), effectsOf(instances), known, body.terminal ? "finish" : "", work, text);
    const finds = [];
    for (let i = 0; i < client.findings(answer); i += 1) {
        const code = client.codeAt(answer, i);
        assert.equal(client.foundLength(answer, i), { LOCAL01: 1, FIELD05: 2 }[code] ?? 0, code);
        const related = label(client.declaredAt(answer, i));
        assert.equal(client.declaredLength(answer, i), code === "FINISH02" && related.startsWith("s") ? 3 : 0, code);
        finds.push([code, label(client.foundAt(answer, i)), related].join(" "));
    }
    const result = { answer, stopped: client.stopped(answer), finds: finds.sort(), exits: null };
    if (!client.accepted(answer)) return result;
    result.exits = [...exitsOf(answer, body).keys()].sort();
    return result;
}

function exitsOf(answer, body) {
    const result = new Map();
    for (let scope = 0; scope < (body.scopes ?? 1); scope += 1) {
        for (let i = 0; i < client.exits(answer, scope); i += 1) {
            const key = [scope, client.exitOperation(answer, scope, i), client.exitWay(answer, scope, i)].join(" ");
            assert.ok(!result.has(key), "exit twice: " + key);
            result.set(key, client.exitSteps(answer, scope, i));
        }
    }
    return result;
}

const count = (length, make) => Array.from({ length }, (_, i) => make(i));

function steps(answer, list) {
    return count(client.stepCount(list), i => {
        const flag = client.stepFlag(answer, list, i);
        if (client.isEither(answer, list, i)) {
            return { flag, first: steps(answer, client.firstSteps(answer, list, i)), second: steps(answer, client.secondSteps(answer, list, i)) };
        }
        const fields = count(client.releasedDepth(answer, list, i), depth => client.releasedField(answer, list, i, depth));
        return { flag, plain: client.isPlain(answer, list, i), place: [client.releasedSlot(answer, list, i), ...fields] };
    });
}

// The facts as the reference reads them.
function plain(answer, body) {
    const exits = exitsOf(answer, body);
    const changes = (flag, value) => count(client.changeCount(answer, flag, value), i => ({
        value, operation: client.changeOperation(answer, flag, value, i), way: client.changeWay(answer, flag, value, i),
        unless: client.changeUnless(answer, flag, value, i),
    }));
    return {
        exit: (...key) => steps(answer, exits.get(key.join(" "))),
        previous: operation => steps(answer, client.previousSteps(answer, operation)),
        flags: count(client.flags(answer), flag => ({
            scope: client.flagScope(answer, flag), start: client.flagStart(answer, flag), changes: [...changes(flag, true), ...changes(flag, false)],
        })),
    };
}

const input = { kind: "input" }, local = { kind: "local" }, temporary = { kind: "temporary" };

test("each read of an unset name is a finding, and its value stays without one", () => {
    // let y; const a = y + y; return y;
    const body = {
        slots: [local, temporary, temporary, temporary, local, temporary],
        operations: [
            { kind: "copy", to: 1, from: 0 }, { kind: "copy", to: 2, from: 0 }, { kind: "sum", to: 3, left: 1, right: 2 },
            { kind: "write", to: 4, value: 3 }, { kind: "copy", to: 5, from: 0 },
        ],
    };
    assert.deepEqual(check(body).finds, ["LOCAL01 0 s0", "LOCAL01 1 s0", "LOCAL01 4 s0"]);
});

test("a write of a refused value does not set the name", () => {
    // let y = y; return y;
    const body = {
        slots: [local, temporary, temporary],
        operations: [{ kind: "copy", to: 1, from: 0 }, { kind: "write", to: 0, value: 1 }, { kind: "copy", to: 2, from: 0 }],
    };
    assert.deepEqual(check(body).finds, ["LOCAL01 0 s0", "LOCAL01 2 s0"]);
});

test("a name is set after a choice only if both arms that go on have set it", () => {
    const arm = (...rest) => [{ kind: "set", to: 1 }, ...rest];
    const body = no => ({
        slots: [input, local, temporary, temporary],
        operations: [{ kind: "copy", to: 2, from: 0 }, { kind: "choose", test: 2, yes: arm(), no }, { kind: "copy", to: 3, from: 1 }],
    });
    assert.deepEqual(check(body([])).finds, ["LOCAL01 3 s1"]);
    assert.deepEqual(check(body(arm())).finds, []);
    assert.deepEqual(check(body([{ kind: "return" }])).finds, []);
});

test("a constant test makes one arm unreachable", () => {
    const body = test => ({
        slots: [local, temporary],
        operations: [{ kind: "fixed", test, yes: [{ kind: "set", to: 0 }], no: [{ kind: "copy", to: 1, from: 0 }] }, { kind: "copy", to: 1, from: 0 }],
    });
    assert.deepEqual(check(body(true)).finds, []);
    assert.deepEqual(check(body(false)).finds, ["LOCAL01 1 s0", "LOCAL01 3 s0"]);
});

test("a scope that is entered again starts empty", () => {
    // while (true) { let y; if (test) copy y; y = 1; }
    const body = {
        slots: [input, { kind: "local", scope: 1 }, { kind: "temporary", scope: 1 }], scopes: 2, loops: 1,
        operations: [{ kind: "loop", mark: 0, step: [], body: [{ kind: "scope", mark: 1, body: [
            { kind: "choose", test: 0, yes: [{ kind: "copy", to: 2, from: 1 }], no: [] }, { kind: "set", to: 1 },
        ] }] }],
    };
    assert.deepEqual(check(body).finds, ["LOCAL01 0 s1"]);
});

test("a loop without a break does not end, and a break skips the step", () => {
    const body = rest => ({
        slots: [input, local, temporary], loops: 1,
        operations: [{ kind: "loop", mark: 0, step: [{ kind: "set", to: 1 }], body: [...rest] }, { kind: "copy", to: 2, from: 1 }],
    });
    const endless = body([]);
    const answer = check(endless);
    assert.deepEqual(answer.finds, []);
    assert.equal(client.completes(answer.answer, endless.operations[0].id), false);
    assert.deepEqual(check(body([{ kind: "choose", test: 0, yes: [{ kind: "break", mark: 0 }], no: [] }])).finds, ["LOCAL01 4 s1"]);
});

test("a call that never returns ends the path, also if it cannot fail", () => {
    const body = { slots: [local, temporary], operations: [{ kind: "call", instance: 0 }, { kind: "copy", to: 1, from: 0 }] };
    assert.deepEqual(check(body, [{ fails: false, completes: false }]).finds, []);
    assert.deepEqual(check(body, [{ fails: true, completes: true }]).finds, ["LOCAL01 1 s0"]);
});

test("each edge out of a scope has one exit, from inside out", () => {
    // { { checked sum; break } } in a loop
    const body = {
        slots: [input, { kind: "temporary", scope: 2 }], scopes: 3, loops: 1,
        operations: [{ kind: "loop", mark: 0, step: [], body: [{ kind: "scope", mark: 1, body: [{ kind: "scope", mark: 2, body: [
            { kind: "sum", to: 1, left: 0, right: 0, checked: true }, { kind: "break", mark: 0 },
        ] }] }] }],
    };
    assert.deepEqual(check(body).exits, ["0 0 failed", "0 5 left", "1 0 failed", "1 1 left", "2 0 failed", "2 1 left"]);
});

test("control leaves the root block only through a leave", () => {
    const slots = [{ kind: "result" }];
    const end = { slots, operations: [{ kind: "set", to: 0 }] };
    assert.throws(() => check(end), /passes the end of the root block/);
    const good = { slots, operations: [{ kind: "set", to: 0 }, { kind: "return" }] };
    assert.deepEqual(check(good).exits, ["0 1 left"]);
    assert.throws(() => check({ slots: [], operations: [], open: true }), /passes the end of the root block/);
    assert.deepEqual(check({ slots: [input], operations: [] }).exits, ["0 0 left"]);
});

test("failure goes from callee to caller through recursion, and not from calls that are not reached", () => {
    const call = instance => ({ kind: "call", instance });
    const bodies = [
        [call(1)], [call(2)], [call(1), call(3)], [{ kind: "set", to: 0 }, { kind: "throw", error: 0 }],
        [call(4)], [{ kind: "fixed", test: false, yes: [call(3)], no: [] }], [{ kind: "return" }, call(3)], [call(8), call(3)], [],
    ];
    const summaries = client.createSummaries();
    bodies.forEach((_, instance) => client.declare(summaries, instance !== 8));
    bodies.forEach((operations, instance) => client.scanBody(summaries, instance, build(client, known, { slots: [temporary], operations })));
    const effects = client.solveAll(summaries);
    assert.deepEqual(bodies.map((_, instance) => client.instanceFails(effects, instance)), [true, true, true, true, false, false, false, false, false]);
});

test("work is refused at the exact limit", () => {
    const body = { slots: [local], operations: [{ kind: "set", to: 0 }, { kind: "set", to: 0 }, { kind: "return" }] };
    assert.equal(check(body, [], 3).stopped, false);
    assert.equal(check(body, [], 2).stopped, true);
});

test("long bodies and deep nesting need no stack", () => {
    const long = { slots: [local], operations: Array.from({ length: 50000 }, () => ({ kind: "set", to: 0 })) };
    assert.deepEqual(check(long).finds, []);
    let operations = [{ kind: "return" }];
    for (let mark = 1500; mark > 0; mark -= 1) operations = [{ kind: "scope", mark, body: operations }];
    assert.equal(check({ slots: [], scopes: 1501, operations }).exits.length, 1501);
});

const instances = [{ fails: false, completes: true }, { fails: true, completes: true }, { fails: true, completes: false }];

// A body with its own temporaries: `fresh(type)` makes a value, `store` puts a new value into a place, `drop` moves one out.
function writer(first, kind = "input") {
    const slots = [{ kind, type: first }, { kind: "input", type: 0 }], temporary = (type, scope = 0) => slots.push({ kind: "temporary", type, scope }) - 1;
    const fresh = type => { const to = temporary(type); return [{ kind: "call", to, instance: 0, inputs: [] }, to]; };
    const store = (to, type) => { const [make, value] = fresh(type); return [make, { kind: "write", to, value }]; };
    const drop = (from, type) => { const to = temporary(type); return [{ kind: "move", to, from }, { kind: "call", instance: 0, inputs: [to] }]; };
    const when = (yes, no = []) => ({ kind: "choose", test: 1, yes, no });
    return { slots, fresh, store, drop, when, fail: { kind: "call", instance: 2, inputs: [] } };
}

// What the last operation releases if it fails: the names of the fields for each path, in this order.
function orders(make) {
    const { slots, store, when, fail } = writer(10, "result"), [a, b, c] = [0, 1, 2].map(field => () => store([0, field], 1));
    const body = { slots, building: true, operations: [{ kind: "begin", to: 0 }, ...make({ a, b, c, when }), fail] }, seen = {};
    compare(body, seen, "the case");
    assert.equal(seen.accepted, 1);
    return seen;
}

test("the release order of an unfinished object follows the arrival of its fields", () => {
    const two = orders(({ a, b, when }) => [when([...a(), ...b()], [...b(), ...a()])]);
    assert.deepEqual([two.flags, two.choices], [1, 1]);
    const again = orders(({ a, b, when }) => [when(a()), ...b(), ...a()]);
    assert.deepEqual([again.flags, again.conditions, again.choices], [2, 1, 1]);
    const cycle = orders(({ a, b, c, when }) => [when([...a(), ...b()], [when([...b(), ...c()], [...c(), ...a()])])]);
    assert.deepEqual([cycle.flags, cycle.choices], [3, 1]);
    const whole = orders(({ a, b, c }) => [...c(), ...b(), ...a()]);
    assert.deepEqual([whole.flags, whole.choices], [0, undefined]);
});

test("a class with one field is not the same as its field", () => {
    const { slots, store, drop, when } = writer(5), run = operations => check({ slots: [...slots], operations }, instances).finds;
    assert.deepEqual(run(drop([0], 5)), []);
    assert.deepEqual(run(drop([0, 0], 1)), ["MOVE02 2 t5.0"]);
    assert.deepEqual(run([when(drop([0], 5), drop([0, 0], 1))]), ["MOVE02 5 t5.0"]);
    assert.deepEqual(run([when(drop([0], 5))]), []);
    assert.deepEqual(run([...drop([0, 0], 1), ...store([0, 0], 1)]), []);
    assert.deepEqual(run([...drop([0, 0], 1), ...store([0], 5)]), ["MOVE02 3 t5.0", "MOVE02 4 t5.0"]);
    assert.deepEqual(run([...drop([0], 5), ...store([0], 5)]), []);
    assert.deepEqual(run([...drop([0], 5), ...store([0, 0], 1)]), ["LOCAL01 3 s0"]);
});

test("the flag of a field is set when the whole object is filled", () => {
    const { slots, store, drop, when } = writer(5), body = operations => ({ slots: [...slots], operations }), seen = {};
    slots.push({ kind: "local", type: 5 });
    const local = slots.length - 1;
    compare(body([...store([local], 5), when(drop([local, 0], 1)), ...store([local, 0], 1)]), seen, "a local");
    compare(body([when(drop([0, 0], 1)), ...store([0, 0], 1), ...drop([0], 5), ...store([0], 5), when(drop([0, 0], 1)), ...store([0, 0], 1)]), seen, "an input");
    assert.deepEqual(seen, { accepted: 2, flags: 2, conditions: 0 });
});

test("a hole has to be filled before something can fail", () => {
    const { slots, store, drop, fail } = writer(3), may = { ...fail, instance: 1 };
    const run = operations => check({ slots: [...slots], operations }, instances).finds;
    assert.deepEqual(run([...drop([0, 0], 1), { ...may }, ...store([0, 0], 1)]), ["MOVE02 2 t3.0"]);
    assert.deepEqual(run([...drop([0, 0], 1), ...store([0, 0], 1), { ...may }]), []);
});

test("each missing field of a new object is a finding, also after a loop", () => {
    const { slots, when } = writer(4, "result");
    const loop = { kind: "loop", mark: 0, step: [], body: [when([{ kind: "break", mark: 0 }])] };
    const body = { slots, loops: 1, building: true, operations: [{ kind: "begin", to: 0 }, loop, { kind: "complete", to: 0 }, { kind: "return" }] };
    assert.deepEqual(check(body, instances).finds, ["FIELD01 4 t4.0", "FIELD01 4 t4.1", "FIELD01 4 t4.2"]);
});

test("the receiver of a terminal method ends field by field", () => {
    const { slots, drop, store } = writer(8), run = operations => check({ slots: [...slots], terminal: true, operations }, instances);
    const good = run(drop([0, 0], 7));
    assert.deepEqual(good.finds, []);
    const list = steps(good.answer, client.exitSteps(good.answer, 0, 0));
    assert.deepEqual(list, [{ flag: null, plain: false, place: [0, 1] }]);
    assert.deepEqual(run([]).finds, ["FINISH02 0 t8.0"]);
    assert.deepEqual(run([...drop([0, 0], 7), ...drop([0, 1], 1)]).finds, ["MOVE02 4 t8.1"]);
    assert.deepEqual(run([...drop([0, 0], 7), ...drop([0, 1], 1), ...store([0, 1], 1)]).finds, []);
});

test("an owned input starts with its flag set", () => {
    const { slots, drop, when } = writer(1), body = { slots, operations: [when(drop([0], 1))] }, { answer } = check(body, instances);
    const { flags } = plain(answer, body);
    assert.deepEqual(flags.map(({ start, scope, changes }) => [start, scope, changes.map(({ value, operation, way }) => [value, operation, way])]), [[true, 0, [[false, 0, "completed"]]]]);
});

test("nested loops start with what the last visit has learned", () => {
    // Each round has a new owner. The loop inside moves it on one path, so it needs a second round in every visit.
    const nest = depth => {
        const slots = [{ kind: "input", type: 0 }];
        const inside = level => {
            if (level === depth) return [];
            const mark = level + 1, add = kind => slots.push({ kind, type: 1, scope: mark }) - 1;
            const owner = add("local"), first = add("temporary"), next = add("temporary"), taken = add("temporary");
            const fill = value => [{ kind: "call", to: value, instance: 0, inputs: [] }, { kind: "write", to: owner, value }];
            const move = [{ kind: "move", to: taken, from: owner }, { kind: "call", instance: 0, inputs: [taken] }];
            const body = [
                { kind: "choose", test: 0, yes: [{ kind: "break", mark: level }], no: [] },
                ...fill(next), ...inside(level + 1), { kind: "choose", test: 0, yes: move, no: [] },
            ];
            return [{ kind: "scope", mark, body: [...fill(first), { kind: "loop", mark: level, step: [], body }] }];
        };
        return { slots, loops: depth, scopes: depth + 1, operations: inside(0) };
    };
    const enough = (depth, work) => !check(nest(depth), instances, work).stopped;
    assert.deepEqual(check(nest(20), instances).finds, []);
    assert.ok(enough(10, 20000) && enough(20, 80000), [10, 20].map(depth => {
        let work = 1000;
        while (!enough(depth, work) && work < 1e8) work *= 2;
        return depth + ": " + work;
    }).join(", "));
});

// Compares everything about one body, and counts what it had.
function compare(body, seen, name) {
    const actual = check(body, instances), wanted = owners(body, instances);
    // It is not known which fields are there together. So an object can seem complete, or a field alone, that never is.
    const parts = ["0", "t" + body.slots[0].type + ".0"], unknown = item => body.building && item.startsWith("FINISH02") && parts.includes(item.split(" ")[2]);
    const loose = actual.finds.filter(item => !wanted.finds.includes(item) && unknown(item));
    assert.deepEqual(actual.finds.filter(item => !loose.includes(item)), wanted.finds, "findings of " + name);
    const add = (key, count = 1) => { seen[key] = (seen[key] ?? 0) + count; };
    for (const code of new Set(wanted.finds.map(item => item.split(" ")[0]))) add(code);
    if (actual.finds.length !== 0) return;
    add("accepted");
    assert.deepEqual(actual.exits, wanted.exits, "exits of " + name);
    for (const [id, [fails, completes]] of wanted.outcomes) {
        assert.equal(client.fails(actual.answer, id), fails, name + " operation " + id);
        assert.equal(client.completes(actual.answer, id), completes, name + " operation " + id);
    }
    const facts = plain(actual.answer, body);
    assert.deepEqual(owners(body, instances, facts).wrong.slice(0, 3), [], "releases of " + name);
    add("flags", facts.flags.length);
    add("conditions", facts.flags.filter(({ changes }) => changes.some(({ unless }) => unless !== null)).length);
    for (const key of [...exitsOf(actual.answer, body).values()]) if (steps(actual.answer, key).some(({ first }) => first !== undefined)) add("choices");
}

function several(from, to, make) {
    const seen = {};
    for (let seed = from; seed <= to; seed += 1) {
        try {
            compare(make(seed), seen, "seed " + seed);
        } catch (error) {
            if (!(error instanceof TooMany)) throw error;
            seen.large = (seen.large ?? 0) + 1;
        }
    }
    return seen;
}

test("random bodies have the findings that real owners give", () => {
    const seen = several(1, 3000, seed => generate(seed));
    for (const code of ["FIELD01", "FIELD03", "FIELD05", "FINISH02", "LOCAL01", "MOVE02"]) assert.ok(seen[code] > 50, JSON.stringify(seen));
});

test("accepted random bodies release each owner once and in order", () => {
    const seen = several(1, 3000, seed => {
        const body = generate(seed, true);
        for (let finds = check(body, instances).finds; finds.length !== 0 && repair(body, finds);) finds = check(body, instances).finds;
        return body;
    });
    assert.ok(seen.accepted > 2000 && seen.flags > 1000 && seen.conditions > 50 && seen.choices > 100, JSON.stringify(seen));
});
