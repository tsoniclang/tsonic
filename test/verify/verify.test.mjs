import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";
import { build, describe, each, failure, generate, repair } from "./bodies.mjs";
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
    const summaries = client.createSummaries(instances.length);
    for (const { completes } of instances) client.declare(summaries, completes, false);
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
    const answer = client.check(build(client, known, body), effectsOf(instances), known, body.terminal ? "finish" : body.waiting ? "suspend" : "", work, text);
    const finds = [];
    for (let i = 0; i < client.findings(answer); i += 1) {
        const code = client.codeAt(answer, i);
        assert.equal(client.foundLength(answer, i), { LOCAL01: 1, FIELD05: 2 }[code] ?? 0, code);
        const related = label(client.declaredAt(answer, i));
        assert.equal(client.declaredLength(answer, i), ["FINISH02", "ARROW02"].includes(code) && related.startsWith("s") ? 3 : 0, code);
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

// What waits for the finalizer: the operation and its way, and the slot with the error or the result.
const waits = (answer, { id }) => count(client.waitCount(answer, id), i => [client.waitOperation(answer, id, i), client.waitWay(answer, id, i),
    client.waitSlot(answer, id, i) - 1].join(" ")).sort();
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

test("a method can be called when the last field of a new object is written", () => {
    // Type 3 has two fields. constructor() { this.a = …; this.b = …; this.read(); }
    const body = (fields, access, kind = "receive") => ({
        slots: [{ kind: "result", type: 3 }, { kind: "temporary", type: 3 }, { kind: "loan", type: 3, content: access }],
        operations: [{ kind: "begin", to: 1 }, ...fields.map(field => ({ kind: "set", to: [1, field] })), { kind, to: 2, from: 1, access },
            { kind: "call", instance: 0, inputs: [2] }, { kind: "set", to: [1, 0] }, { kind: "set", to: [1, 1] }, { kind: "complete", to: 1 }, { kind: "write", to: 0, value: 1 }, { kind: "return" }],
    });
    const calls = [{ fails: false, completes: true }], finds = (...given) => {
        const answer = client.check(build(client, known, body(...given)), effectsOf(calls), known, "", most, text);
        return Array.from({ length: client.findings(answer) }, (_, i) => [client.codeAt(answer, i), label(client.foundAt(answer, i)), client.declaredLength(answer, i)].join(" "));
    };
    assert.deepEqual(finds([0, 1], "read"), []);
    assert.deepEqual(finds([0, 1], "mut"), []);
    assert.deepEqual(finds([0], "read"), ["FIELD03 2 4"]);
    assert.deepEqual(finds([0], "mut"), ["FIELD03 2 4"]);
    assert.deepEqual(finds([0, 1], "read", "lend"), ["FIELD03 3 0"]);
    assert.deepEqual(finds([0, 1], "mut", "lend"), ["FIELD03 3 0"]);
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
    const summaries = client.createSummaries(bodies.length);
    bodies.forEach((_, instance) => client.declare(summaries, instance !== 8, false));
    bodies.forEach((operations, instance) => client.scanBody(summaries, instance, build(client, known, { slots: [temporary], operations }), known));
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
    const body = { slots, loops: 1, building: true, operations: [{ kind: "begin", to: 0 }, loop, { kind: "return" }] };
    assert.deepEqual(check(body, instances).finds, ["FIELD01 4 t4.0", "FIELD01 4 t4.1", "FIELD01 4 t4.2"]);
});

test("a finalizer can still write a field after the return of a constructor", () => {
    const { slots, store } = writer(5, "result");
    const body = (inside, after) => ({ slots: [...slots], building: true, operations: [{ kind: "begin", to: 0 },
        { kind: "protect", body: [...inside, { kind: "return" }], finalizer: after }] });
    assert.deepEqual(check(body([], store([0, 0], 1)), instances).finds, []);
    assert.deepEqual(check(body(store([0, 0], 1), []), instances).finds, []);
    assert.deepEqual(check(body([], []), instances).finds, ["FIELD01 1 t5.0"]);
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

// Blocks and slots of protected regions. `guard` gives the rows of one: `last` is the finalizer.
function guards(first, kind = "result") {
    const slots = [{ kind, type: first }, { kind: "input", type: 0 }], rest = { slots, scopes: 1, loops: 1 };
    const add = (kind, type, scope = 0) => slots.push({ kind, type, scope }) - 1, scope = body => ({ kind: "scope", mark: rest.scopes++, body });
    const guard = ({ body, handler, last }) => {
        const row = { kind: "protect", body: [scope(body)] };
        if (handler) {
            row.handler = [scope(handler)];
            row.error = add("error", failure, row.handler[0].mark);
        }
        if (!last) return row;
        row.finalizer = [scope(last)];
        const outer = scope([row]);
        row.pending = add("pending", failure, outer.mark);
        return Object.assign(outer, { row });
    };
    const make = type => { const to = add("temporary", type); return [{ kind: "call", to, instance: 0, inputs: [] }, to]; };
    // Inside a finalizer the return has a result slot of its own.
    const give = (to = 0) => { const [row, value] = make(first); return [row, { kind: "write", to, value }, { kind: "return", value: to }]; };
    const late = () => give(add("result", first));
    const loop = body => ({ kind: "loop", mark: 0, step: [], body: [scope(body)] }), leave = { kind: "break", mark: 0 };
    const fail = instance => ({ kind: "call", instance, inputs: [] }), when = (yes, no = []) => ({ kind: "choose", test: 1, yes, no });
    const throws = () => { const error = add("temporary", 0); return [{ kind: "set", to: error }, { kind: "throw", error }]; };
    const run = (...operations) => { const body = { ...rest, operations }; return { ...check(body, instances), body }; };
    return { slots, add, guard, make, give, late, loop, leave, fail, when, throws, run };
}

test("a result that a finalizer replaces or abandons is released once", () => {
    // while (true) { try { return new T(); } finally { break; } } return new T();
    const { guard, give, loop, leave, run } = guards(1), region = guard({ body: give(), last: [leave] });
    const { finds, answer, body } = run(loop([region]), ...give());
    assert.deepEqual(finds, []);
    const jump = region.row.finalizer[0].body[0].id, back = region.row.body[0].body[2].id;
    assert.deepEqual(waits(answer, region.row), [back + " left 0"]);
    const { exit } = plain(answer, body);
    assert.deepEqual(exit(region.mark, jump, "left"), [{ flag: 0, plain: false, place: [0] }]);
    compare(body, {}, "abandoned by a break");

    // try { return new T(); } finally { return new T(); }
    const other = guards(1), second = other.guard({ body: other.give(), last: other.late() }), both = other.run(second);
    assert.deepEqual(both.finds, []);
    const lists = plain(both.answer, both.body), [, write, end] = second.row.finalizer[0].body;
    assert.deepEqual(lists.previous(write.id), []);
    assert.deepEqual(lists.exit(second.mark, end.id, "left"), [{ flag: 0, plain: false, place: [0] }]);
    compare(both.body, {}, "replaced");
});

test("a result that has to be finished cannot be abandoned", () => {
    for (const [name, last] of Object.entries({ break: ({ leave }) => [leave], throw: ({ throws }) => throws(), return: ({ late }) => late(),
        call: ({ fail }) => [fail(1)] })) {
        const it = guards(7), region = it.guard({ body: it.give(), last: last(it) }), { finds } = it.run(it.loop([region]), ...it.give());
        const stored = region.row.body[0].body[1].id, inside = region.row.finalizer[0].body, at = inside.at(-1).id;
        assert.deepEqual(finds, ["FINISH02 " + at + " " + stored], name);
    }
    // The second value can fail to come. The first one is abandoned on both edges.
    const it = guards(7), value = it.add("temporary", 7), to = it.add("result", 7), next = { kind: "call", to: value, instance: 1, inputs: [] };
    const region = it.guard({ body: it.give(), last: [next, { kind: "write", to, value }, { kind: "return", value: to }] }), { finds } = it.run(region);
    const stored = region.row.body[0].body[1].id;
    assert.deepEqual(finds, [next.id, next.id + 2].map(at => "FINISH02 " + at + " " + stored).sort());
});

test("only the edge that still has an owner is a finding after a finalizer", () => {
    // const tx = new Tx(); try { first(); finish(tx); second(); } finally { note(); }
    const it = guards(7, "input"), taken = it.add("temporary", 7), [first, second] = [it.fail(1), it.fail(1)];
    const region = it.guard({ body: [first, { kind: "move", to: taken, from: 0 }, { kind: "call", instance: 0, inputs: [taken] }, second], last: [it.fail(0)] });
    const { finds } = it.run(region, { kind: "return" });
    assert.deepEqual(finds, ["FINISH02 " + first.id + " s0"]);
});

test("a finalizer inside a finalizer keeps the results apart", () => {
    // try { return a; } finally { try { if (c) return b; } finally { note(); } }
    for (const type of [1, 7]) {
        const it = guards(type), inner = it.guard({ body: [it.when(it.late())], last: [it.fail(0)] });
        const { finds, body } = it.run(it.guard({ body: it.give(), last: [inner] }));
        assert.equal(finds.length, type === 1 ? 0 : 1);
        if (type === 1) compare(body, {}, "nested");
    }
});

test("the states of an outer finalizer stay apart while an inner one is walked", () => {
    // Slot 0 is moved on one way into the outer finalizer. Its inner region again has two states.
    for (const type of [1, 7]) {
        const it = guards(type, "input"), [a, b] = [it.add("temporary", type), it.add("temporary", type)], local = it.add("local", type);
        const [make, value] = it.make(type), use = slot => ({ kind: "call", instance: 0, inputs: [slot] });
        const inner = it.guard({ body: [it.fail(1), { kind: "move", to: b, from: local }, use(b), it.fail(1)], last: [it.fail(0)] });
        const outer = it.guard({ body: [it.fail(1), { kind: "move", to: a, from: 0 }, use(a), it.fail(1)], last: [make, { kind: "write", to: local, value }, inner] });
        const { finds, body } = it.run(outer, { kind: "return" });
        const first = outer.row.body[0].body[0].id, [again, , , last] = inner.row.body[0].body.map(({ id }) => id);
        assert.deepEqual(finds, type === 1 ? [] : [[first, 0], [again, 0], [again, local], [last, 0]].map(([at, slot]) => "FINISH02 " + at + " s" + slot).sort());
        compare(body, {}, "two groups inside of two groups");
    }
});

test("a handler that nothing reaches is not walked, and its error is there once", () => {
    const it = guards(1, "input"), region = it.guard({ body: [it.fail(0)], handler: [it.fail(2)] });
    const { answer, body } = it.run(region, { kind: "return" });
    assert.equal(client.fails(answer, region.handler[0].body[0].id), false);
    assert.equal(body.operations.length, 2);
    const other = guards(1, "input"), to = other.add("temporary", failure), rows = [{ kind: "throw", error: to }];
    const again = other.guard({ body: [other.fail(1)], handler: [other.when([{ kind: "move", to, from: 0 }]), ...rows] });
    for (const row of again.handler[0].body[0].yes) row.from = [again.error];
    again.handler[0].body.splice(1, 0, { kind: "move", to, from: [again.error] });
    const { finds } = other.run(again, { kind: "return" });
    assert.deepEqual(finds, ["LOCAL01 " + again.handler[0].body[1].id + " s" + again.error]);
});

test("an error that a handler catches does not leave the function", () => {
    const summaries = client.createSummaries(7), make = operations => {
        const it = guards(0, "input");
        return { slots: it.slots, scopes: 6, operations: operations(it) };
    };
    const bodies = [
        it => it.throws(), it => [it.guard({ body: [it.fail(0)], handler: [] })], it => [it.guard({ body: [it.fail(0)], handler: [it.fail(1)] })],
        it => [it.guard({ body: [it.fail(0)], handler: [it.fail(0)] })], it => [it.guard({ body: [it.fail(1)], last: [it.fail(0)] })],
        it => [it.guard({ body: [it.fail(1)], handler: it.throws() })], it => [it.guard({ body: [it.fail(0)], last: [{ kind: "return" }] })],
    ];
    bodies.forEach(() => client.declare(summaries, true, false));
    bodies.forEach((operations, instance) => client.scanBody(summaries, instance, build(client, known, make(operations)), known));
    const effects = client.solveAll(summaries);
    // A handler counts as reached if anything in the body is called.
    assert.deepEqual(bodies.map((_, instance) => client.instanceFails(effects, instance)), [true, false, false, true, true, true, false]);
});

test("many edges into one finalizer, and many finalizers around one edge, cost little", () => {
    const most = 400_000, wide = guards(1, "input");
    assert.equal(check({ slots: wide.slots, scopes: 5, operations: [wide.guard({ body: count(1000, () => wide.fail(1)), last: [wide.fail(0)] })] }, instances, most).stopped, false);
    const nest = (depth, last) => {
        const it = guards(1, "input");
        let body = [it.fail(1)];
        for (let level = 0; level < depth; level += 1) body = [it.guard({ body, last: last(it) })];
        return it.run(...body, { kind: "return" }).stopped;
    };
    assert.equal(nest(60, it => [it.fail(0)]), false);
    assert.equal(nest(60, it => [it.fail(1)]), false);
});

// Compares everything about one body, and counts what it had.
function compare(body, seen, name) {
    const actual = check(body, instances), wanted = owners(body, instances), stores = new Set();
    // Two returns with the same state wait together. The finding names one of them.
    each(body.operations, ({ kind, to, id }) => { if (kind === "write" && body.slots[to]?.kind === "result") stores.add(String(id)); });
    const one = item => { const [code, at, related] = item.split(" "); return code === "FINISH02" && stores.has(related) ? code + " " + at + " result" : item; };
    // Several regions can have closed the body on the way to one suspension. The finding names one of them.
    actual.finds = actual.finds.map(item => item.startsWith("CLOSE01") && wanted.closings.has(Number(item.split(" ")[2])) ? item.replace(/\d+$/, "") : item);
    for (const answer of [actual, wanted]) answer.finds = [...new Set(answer.finds.map(one))].sort();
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
    each(body.operations, ({ kind, id }) => {
        if (!["start", "await", "yield"].includes(kind)) return;
        const slots = count(client.liveCount(actual.answer, id), i => client.liveSlot(actual.answer, id, i)).sort((a, b) => a - b);
        assert.deepEqual(slots, [...wanted.live].map(item => item.split(" ").map(Number)).filter(([at]) => at === id).map(([, slot]) => slot).sort((a, b) => a - b),
            "what lives across operation " + id + " of " + name);
        add("suspensions");
        add("living", slots.length);
    });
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

test("random bodies with protected regions have the findings that real owners give", () => {
    const seen = several(1, 4000, seed => generate(seed, false, true));
    console.log(JSON.stringify(seen));
    for (const code of ["FIELD01", "FINISH02", "LOCAL01", "MOVE02"]) assert.ok(seen[code] > 50, JSON.stringify(seen));
});

test("accepted random bodies with protected regions release each owner once and in order", () => {
    const seen = several(1, 4000, seed => {
        const body = generate(seed, true, true);
        for (let finds = check(body, instances).finds; finds.length !== 0 && repair(body, finds);) finds = check(body, instances).finds;
        return body;
    });
    console.log(JSON.stringify(seen));
    assert.ok(seen.accepted > 2000 && seen.flags > 1000 && seen.conditions > 50 && seen.choices > 100, JSON.stringify(seen));
});

test("random bodies with suspensions have the findings that real owners give", () => {
    const seen = several(1, 1500, seed => {
        const body = generate(seed, seed % 4 < 2, seed % 2 === 0, true);
        if (seed % 4 >= 2) return body;
        // CLOSE01 comes only where nothing else is found.
        const others = () => check(body, instances).finds.filter(text => !text.startsWith("CLOSE01"));
        for (let finds = others(); finds.length !== 0 && repair(body, finds);) finds = others();
        return body;
    });
    for (const code of ["CLOSE01", "FINISH02", "LOCAL01", "MOVE02"]) assert.ok(seen[code] > 50, JSON.stringify(seen));
});

test("accepted random bodies with suspensions keep what is needed and release it at each of them", () => {
    const seen = several(1, 1500, seed => {
        const body = generate(seed, true, seed % 2 === 0, true);
        for (let finds = check(body, instances).finds; finds.length !== 0 && repair(body, finds);) finds = check(body, instances).finds;
        return body;
    });
    assert.ok(seen.accepted > 1000 && seen.suspensions > 2000 && seen.living > 4000, JSON.stringify(seen));
});

test("a captured value is whole when the closure ends", () => {
    // Type 4 owns two parts. The capture is slot 0.
    const slots = [{ kind: "capture", type: 4 }, { kind: "temporary", type: 1 }, { kind: "temporary", type: 1 }, { kind: "temporary", type: 0 }];
    const run = (operations, extra = {}) => check({ slots, operations, ...extra }, instances).finds;
    const move = { kind: "move", to: 1, from: [0, 1] }, fill = { kind: "write", value: 2, to: [0, 1] };
    const make = instance => ({ kind: "call", to: 2, instance, inputs: [] });
    assert.deepEqual(run([move]), ["ARROW02 1 s0"]);
    assert.deepEqual(run([move, make(0), fill]), []);
    // The call can fail while the part is missing.
    assert.deepEqual(run([move, make(1), fill]), ["ARROW02 1 s0"]);
    assert.deepEqual(run([make(1), move, fill]), []);
    assert.deepEqual(run([{ kind: "move", to: 1, from: [0] }].map(row => ({ ...row, to: 4 })), { slots: [...slots, { kind: "temporary", type: 4 }] }), ["ARROW02 1 s0"]);
    // One arm leaves the hole.
    const arm = body => [{ kind: "scope", mark: body.mark, body: body.rows }];
    const choice = rows => [{ kind: "set", to: 3 }, move, { kind: "choose", test: 3, yes: arm({ mark: 1, rows: [make(0), fill] }), no: arm({ mark: 2, rows }) }];
    assert.equal(run(choice([]), { scopes: 3 }).length, 1);
    assert.deepEqual(run(choice([make(0), fill]), { scopes: 3 }), []);
    assert.deepEqual(run([{ kind: "set", to: 3 }, move, { kind: "throw", error: 3 }]), ["ARROW02 2 s0"]);
});
