import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build, failure } from "./bodies.mjs";
import {
    check,
    client,
    count,
    effectsOf,
    instances,
    known,
    label,
    most,
    plain,
    start,
    steps,
    text,
    waits,
} from "./check.mjs";
import { compare } from "./compare.mjs";

before(start);

const input = { kind: "input" },
    local = { kind: "local" },
    temporary = { kind: "temporary" };

test("each read of an unset name is a finding, and its value stays without one", () => {
    // let y; const a = y + y; return y;
    const body = {
        slots: [local, temporary, temporary, temporary, local, temporary],
        operations: [
            { kind: "copy", to: 1, from: 0 },
            { kind: "copy", to: 2, from: 0 },
            { kind: "arithmetic", to: 3, left: 1, right: 2 },
            { kind: "write", to: 4, value: 3 },
            { kind: "copy", to: 5, from: 0 },
        ],
    };
    assert.deepEqual(check(body).finds, ["LOCAL01 0 s0", "LOCAL01 1 s0", "LOCAL01 4 s0"]);
});

test("a write of a refused value does not set the name", () => {
    // let y = y; return y;
    const body = {
        slots: [local, temporary, temporary],
        operations: [
            { kind: "copy", to: 1, from: 0 },
            { kind: "write", to: 0, value: 1 },
            { kind: "copy", to: 2, from: 0 },
        ],
    };
    assert.deepEqual(check(body).finds, ["LOCAL01 0 s0", "LOCAL01 2 s0"]);
});

test("a name is set after a choice only if both arms that go on have set it", () => {
    const arm = (...rest) => [{ kind: "set", to: 1 }, ...rest];
    const body = no => ({
        slots: [input, local, temporary, temporary],
        operations: [
            { kind: "copy", to: 2, from: 0 },
            { kind: "choose", test: 2, yes: arm(), no },
            { kind: "copy", to: 3, from: 1 },
        ],
    });
    assert.deepEqual(check(body([])).finds, ["LOCAL01 3 s1"]);
    assert.deepEqual(check(body(arm())).finds, []);
    assert.deepEqual(check(body([{ kind: "return" }])).finds, []);
});

test("a method can be called when the last field of a new object is written", () => {
    // Type 3 has two fields. constructor() { this.a = …; this.b = …; this.read(); }
    const body = (fields, access, kind = "receive") => ({
        slots: [
            { kind: "result", type: 3 },
            { kind: "temporary", type: 3 },
            { kind: "loan", type: 3, content: access },
        ],
        operations: [
            { kind: "begin", to: 1 },
            ...fields.map(field => ({ kind: "set", to: [1, field] })),
            { kind, to: 2, from: 1, access },
            { kind: "call", instance: 0, inputs: [2] },
            { kind: "set", to: [1, 0] },
            { kind: "set", to: [1, 1] },
            { kind: "complete", to: 1 },
            { kind: "write", to: 0, value: 1 },
            { kind: "return" },
        ],
    });
    const calls = [{ fails: false, completes: true }],
        finds = (...given) => {
            const answer = client.check(
                build(client, known, body(...given)),
                effectsOf(calls),
                client.answersFor(text, known, ""),
                most,
            );
            return Array.from({ length: client.findings(answer) }, (_, i) =>
                [client.codeAt(answer, i), label(client.foundAt(answer, i)), client.declaredLength(answer, i)].join(
                    " ",
                ),
            );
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
        operations: [
            { kind: "fixed", test, yes: [{ kind: "set", to: 0 }], no: [{ kind: "copy", to: 1, from: 0 }] },
            { kind: "copy", to: 1, from: 0 },
        ],
    });
    assert.deepEqual(check(body(true)).finds, []);
    assert.deepEqual(check(body(false)).finds, ["LOCAL01 1 s0", "LOCAL01 3 s0"]);
});

test("a scope that is entered again starts empty", () => {
    // while (true) { let y; if (test) copy y; y = 1; }
    const body = {
        slots: [input, { kind: "local", scope: 1 }, { kind: "temporary", scope: 1 }],
        scopes: 2,
        loops: 1,
        operations: [
            {
                kind: "loop",
                mark: 0,
                step: [],
                body: [
                    {
                        kind: "scope",
                        mark: 1,
                        body: [
                            { kind: "choose", test: 0, yes: [{ kind: "copy", to: 2, from: 1 }], no: [] },
                            { kind: "set", to: 1 },
                        ],
                    },
                ],
            },
        ],
    };
    assert.deepEqual(check(body).finds, ["LOCAL01 0 s1"]);
});

test("a loop without a break does not end, and a break skips the step", () => {
    const body = rest => ({
        slots: [input, local, temporary],
        loops: 1,
        operations: [
            { kind: "loop", mark: 0, step: [{ kind: "set", to: 1 }], body: [...rest] },
            { kind: "copy", to: 2, from: 1 },
        ],
    });
    const endless = body([]);
    const answer = check(endless);
    assert.deepEqual(answer.finds, []);
    assert.equal(client.completes(answer.answer, endless.operations[0].id), false);
    assert.deepEqual(check(body([{ kind: "choose", test: 0, yes: [{ kind: "break", mark: 0 }], no: [] }])).finds, [
        "LOCAL01 4 s1",
    ]);
});

test("a call that never returns ends the path, also if it cannot fail", () => {
    const body = {
        slots: [local, temporary],
        operations: [
            { kind: "call", instance: 0 },
            { kind: "copy", to: 1, from: 0 },
        ],
    };
    assert.deepEqual(check(body, [{ fails: false, completes: false }]).finds, []);
    assert.deepEqual(check(body, [{ fails: true, completes: true }]).finds, ["LOCAL01 1 s0"]);
});

test("each edge out of a scope has one exit, from inside out", () => {
    // { { checked sum; break } } in a loop
    const body = {
        slots: [input, { kind: "temporary", scope: 2 }],
        scopes: 3,
        loops: 1,
        operations: [
            {
                kind: "loop",
                mark: 0,
                step: [],
                body: [
                    {
                        kind: "scope",
                        mark: 1,
                        body: [
                            {
                                kind: "scope",
                                mark: 2,
                                body: [
                                    { kind: "arithmetic", to: 1, left: 0, right: 0, divide: true },
                                    { kind: "break", mark: 0 },
                                ],
                            },
                        ],
                    },
                ],
            },
        ],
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
        [call(1)],
        [call(2)],
        [call(1), call(3)],
        [
            { kind: "set", to: 0 },
            { kind: "throw", error: 0 },
        ],
        [call(4)],
        [{ kind: "fixed", test: false, yes: [call(3)], no: [] }],
        [{ kind: "return" }, call(3)],
        [call(8), call(3)],
        [],
    ];
    const summaries = client.createSummaries(bodies.length, known);
    bodies.forEach((_, instance) => client.declare(summaries, instance !== 8, false));
    bodies.forEach(
        (operations, instance) =>
            client.giveBody(summaries, instance, build(client, known, { slots: [temporary], operations })),
        known,
    );
    const effects = client.solveAll(summaries);
    assert.deepEqual(
        bodies.map((_, instance) => client.instanceFails(effects, instance)),
        [true, true, true, true, false, false, false, false, false],
    );
});

test("work is refused at the exact limit", () => {
    // One for each operation, for the conditions and for the owners.
    const body = { slots: [local], operations: [{ kind: "set", to: 0 }, { kind: "set", to: 0 }, { kind: "return" }] };
    assert.equal(check(body, [], 6).stopped, false);
    assert.equal(check(body, [], 5).stopped, true);
});

test("long bodies and deep nesting need no stack", () => {
    const long = { slots: [local], operations: Array.from({ length: 50000 }, () => ({ kind: "set", to: 0 })) };
    assert.deepEqual(check(long).finds, []);
    let operations = [{ kind: "return" }];
    for (let mark = 1500; mark > 0; mark -= 1) {
        operations = [{ kind: "scope", mark, body: operations }];
    }
    assert.equal(check({ slots: [], scopes: 1501, operations }).exits.length, 1501);
});

// A body with its own temporaries: `fresh(type)` makes a value, `store` puts a new value into a place, `drop` moves one out.
function writer(first, kind = "input") {
    const slots = [
            { kind, type: first },
            { kind: "input", type: 0 },
        ],
        temporary = (type, scope = 0) => slots.push({ kind: "temporary", type, scope }) - 1;
    const fresh = type => {
        const to = temporary(type);
        return [{ kind: "call", to, instance: 0, inputs: [] }, to];
    };
    const store = (to, type) => {
        const [make, value] = fresh(type);
        return [make, { kind: "write", to, value }];
    };
    const drop = (from, type) => {
        const to = temporary(type);
        return [
            { kind: "move", to, from },
            { kind: "call", instance: 0, inputs: [to] },
        ];
    };
    const when = (yes, no = []) => ({ kind: "choose", test: 1, yes, no });
    return { slots, fresh, store, drop, when, fail: { kind: "call", instance: 2, inputs: [] } };
}

test("an owner present at the first exit and empty at the next costs one more look", () => {
    // if (b) return; take(move(r));
    // The temporary is empty at both exits. Only r changes from present to empty.
    const { slots, when, drop } = writer(1);
    const body = { slots, operations: [when([{ kind: "return" }]), ...drop(0, 1)] };
    assert.equal(check(body, instances, 12).stopped, true);
    const result = check(body, instances, 13);
    assert.equal(result.stopped, false);
    assert.deepEqual(result.finds, []);
});

// What the last operation releases if it fails: the names of the fields for each path, in this order.
function orders(make) {
    const { slots, store, when, fail } = writer(10, "result"),
        [a, b, c] = [0, 1, 2].map(field => () => store([0, field], 1));
    const body = { slots, building: true, operations: [{ kind: "begin", to: 0 }, ...make({ a, b, c, when }), fail] },
        seen = {};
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
    const { slots, store, drop, when } = writer(5),
        run = operations => check({ slots: [...slots], operations }, instances).finds;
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
    const { slots, store, drop, when } = writer(5),
        body = operations => ({ slots: [...slots], operations }),
        seen = {};
    slots.push({ kind: "local", type: 5 });
    const local = slots.length - 1;
    compare(body([...store([local], 5), when(drop([local, 0], 1)), ...store([local, 0], 1)]), seen, "a local");
    compare(
        body([
            when(drop([0, 0], 1)),
            ...store([0, 0], 1),
            ...drop([0], 5),
            ...store([0], 5),
            when(drop([0, 0], 1)),
            ...store([0, 0], 1),
        ]),
        seen,
        "an input",
    );
    assert.deepEqual(seen, { accepted: 2, flags: 2, conditions: 0 });
});

test("a hole has to be filled before something can fail", () => {
    const { slots, store, drop, fail } = writer(3),
        may = { ...fail, instance: 1 };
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
    const body = (inside, after) => ({
        slots: [...slots],
        scopes: 3,
        building: true,
        operations: [
            { kind: "begin", to: 0 },
            {
                kind: "protect",
                body: [{ kind: "scope", mark: 1, body: [...inside, { kind: "return" }] }],
                finalizer: [{ kind: "scope", mark: 2, body: after }],
            },
        ],
    });
    assert.deepEqual(check(body([], store([0, 0], 1)), instances).finds, []);
    assert.deepEqual(check(body(store([0, 0], 1), []), instances).finds, []);
    assert.deepEqual(check(body([], []), instances).finds, ["FIELD01 1 t5.0"]);
});

test("the receiver of a terminal method ends field by field", () => {
    const { slots, drop, store } = writer(8),
        run = operations => check({ slots: [...slots], terminal: true, operations }, instances);
    const good = run(drop([0, 0], 7));
    assert.deepEqual(good.finds, []);
    const list = steps(good.answer, client.exitSteps(good.answer, 0, 0));
    assert.deepEqual(list, [{ flag: null, plain: false, place: [0, 1] }]);
    assert.deepEqual(run([]).finds, ["FINISH02 0 t8.0"]);
    assert.deepEqual(run([...drop([0, 0], 7), ...drop([0, 1], 1)]).finds, ["MOVE02 4 t8.1"]);
    assert.deepEqual(run([...drop([0, 0], 7), ...drop([0, 1], 1), ...store([0, 1], 1)]).finds, []);
});

test("an owned input starts with its flag set", () => {
    const { slots, drop, when } = writer(1),
        body = { slots, operations: [when(drop([0], 1))] },
        { answer } = check(body, instances);
    const { flags, exit, action } = plain(answer, body);
    const move = body.operations[0].yes[0],
        end = exit(0, body.operations.at(-1).id, "left");
    assert.deepEqual(end, [{ flag: 0, plain: false, place: [0] }]);
    // The move consumes the input on one path. On the other the guarded end consumes it.
    assert.deepEqual(
        flags.map(({ start, scope }) => [start, scope]),
        [[true, 0]],
    );
    assert.deepEqual(flags[0].changes.map(({ value, operation, way }) => [way, operation, value]).sort(), [
        ["completed", move.id, false],
        ["end", action(end[0]), false],
    ]);
});

test("nested loops start with what the last visit has learned", () => {
    // Each round has a new owner. The loop inside moves it on one path, so it needs a second round in every visit.
    const nest = depth => {
        const slots = [{ kind: "input", type: 0 }];
        const inside = level => {
            if (level === depth) {
                return [];
            }
            const mark = level + 1,
                add = kind => slots.push({ kind, type: 1, scope: mark }) - 1;
            const owner = add("local"),
                first = add("temporary"),
                next = add("temporary"),
                taken = add("temporary");
            const fill = value => [
                { kind: "call", to: value, instance: 0, inputs: [] },
                { kind: "write", to: owner, value },
            ];
            const move = [
                { kind: "move", to: taken, from: owner },
                { kind: "call", instance: 0, inputs: [taken] },
            ];
            const body = [
                { kind: "choose", test: 0, yes: [{ kind: "break", mark: level }], no: [] },
                ...fill(next),
                ...inside(level + 1),
                { kind: "choose", test: 0, yes: move, no: [] },
            ];
            return [{ kind: "scope", mark, body: [...fill(first), { kind: "loop", mark: level, step: [], body }] }];
        };
        return { slots, loops: depth, scopes: depth + 1, operations: inside(0) };
    };
    const enough = (depth, work) => !check(nest(depth), instances, work).stopped;
    assert.deepEqual(check(nest(20), instances).finds, []);
    assert.ok(
        enough(10, 20000) && enough(20, 80000),
        [10, 20]
            .map(depth => {
                let work = 1000;
                while (!enough(depth, work) && work < 1e8) {
                    work *= 2;
                }
                return depth + ": " + work;
            })
            .join(", "),
    );
});

// Blocks and slots of protected regions. `guard` gives the rows of one: `last` is the finalizer.
function guards(first, kind = "result") {
    const slots = [
            { kind, type: first },
            { kind: "input", type: 0 },
        ],
        rest = { slots, scopes: 1, loops: 1 };
    const add = (kind, type, scope = 0) => slots.push({ kind, type, scope }) - 1,
        scope = body => ({ kind: "scope", mark: rest.scopes++, body });
    const guard = ({ body, handler, last }) => {
        const row = { kind: "protect", body: [scope(body)] };
        if (handler) {
            row.handler = [scope(handler)];
            row.error = add("error", failure, row.handler[0].mark);
        }
        if (!last) {
            return row;
        }
        row.finalizer = [scope(last)];
        const outer = scope([row]);
        row.pending = add("pending", failure, outer.mark);
        return Object.assign(outer, { row });
    };
    const make = type => {
        const to = add("temporary", type);
        return [{ kind: "call", to, instance: 0, inputs: [] }, to];
    };
    // Inside a finalizer the return has a result slot of its own.
    const give = (to = 0) => {
        const [row, value] = make(first);
        return [row, { kind: "write", to, value }, { kind: "return", value: to }];
    };
    const late = () => give(add("result", first));
    const loop = body => ({ kind: "loop", mark: 0, step: [], body: [scope(body)] }),
        leave = { kind: "break", mark: 0 };
    const fail = instance => ({ kind: "call", instance, inputs: [] }),
        when = (yes, no = []) => ({ kind: "choose", test: 1, yes, no });
    const throws = () => {
        const error = add("temporary", 0);
        return [
            { kind: "set", to: error },
            { kind: "throw", error },
        ];
    };
    const run = (...operations) => {
        const body = { ...rest, operations };
        return { ...check(body, instances), body };
    };
    return { slots, add, guard, make, give, late, loop, leave, fail, when, throws, run };
}

test("a result that a finalizer replaces or abandons is released once", () => {
    // while (true) { try { return new T(); } finally { break; } } return new T();
    const { guard, give, loop, leave, run } = guards(1),
        region = guard({ body: give(), last: [leave] });
    const { finds, answer, body } = run(loop([region]), ...give());
    assert.deepEqual(finds, []);
    const jump = region.row.finalizer[0].body[0].id,
        back = region.row.body[0].body[2].id;
    assert.deepEqual(waits(answer, region.row), [back + " left 0"]);
    const { exit } = plain(answer, body);
    assert.deepEqual(exit(region.mark, jump, "left"), [{ flag: 0, plain: false, place: [0] }]);
    compare(body, {}, "abandoned by a break");

    // try { return new T(); } finally { return new T(); }
    const other = guards(1),
        second = other.guard({ body: other.give(), last: other.late() }),
        both = other.run(second);
    assert.deepEqual(both.finds, []);
    const lists = plain(both.answer, both.body),
        [, write, end] = second.row.finalizer[0].body;
    assert.deepEqual(lists.previous(write.id), []);
    assert.deepEqual(lists.exit(second.mark, end.id, "left"), [{ flag: 0, plain: false, place: [0] }]);
    compare(both.body, {}, "replaced");
});

test("a result that has to be finished cannot be abandoned", () => {
    for (const [name, last] of Object.entries({
        break: ({ leave }) => [leave],
        throw: ({ throws }) => throws(),
        return: ({ late }) => late(),
        call: ({ fail }) => [fail(1)],
    })) {
        const it = guards(7),
            region = it.guard({ body: it.give(), last: last(it) }),
            { finds } = it.run(it.loop([region]), ...it.give());
        const stored = region.row.body[0].body[1].id,
            inside = region.row.finalizer[0].body,
            at = inside.at(-1).id;
        assert.deepEqual(finds, ["FINISH02 " + at + " " + stored], name);
    }
    // The second value can fail to come. The first one is abandoned on both edges.
    const it = guards(7),
        value = it.add("temporary", 7),
        to = it.add("result", 7),
        next = { kind: "call", to: value, instance: 1, inputs: [] };
    const region = it.guard({
            body: it.give(),
            last: [next, { kind: "write", to, value }, { kind: "return", value: to }],
        }),
        { finds } = it.run(region);
    const stored = region.row.body[0].body[1].id;
    assert.deepEqual(finds, [next.id, next.id + 2].map(at => "FINISH02 " + at + " " + stored).sort());
});

test("only the edge that still has an owner is a finding after a finalizer", () => {
    // const tx = new Tx(); try { first(); finish(tx); second(); } finally { note(); }
    const it = guards(7, "input"),
        taken = it.add("temporary", 7),
        [first, second] = [it.fail(1), it.fail(1)];
    const region = it.guard({
        body: [first, { kind: "move", to: taken, from: 0 }, { kind: "call", instance: 0, inputs: [taken] }, second],
        last: [it.fail(0)],
    });
    const { finds } = it.run(region, { kind: "return" });
    assert.deepEqual(finds, ["FINISH02 " + first.id + " s0"]);
});

test("a finalizer inside a finalizer keeps the results apart", () => {
    // try { return a; } finally { try { if (c) return b; } finally { note(); } }
    for (const type of [1, 7]) {
        const it = guards(type),
            inner = it.guard({ body: [it.when(it.late())], last: [it.fail(0)] });
        const { finds, body } = it.run(it.guard({ body: it.give(), last: [inner] }));
        assert.equal(finds.length, type === 1 ? 0 : 1);
        if (type === 1) {
            compare(body, {}, "nested");
        }
    }
});

test("the states of an outer finalizer stay apart while an inner one is walked", () => {
    // Slot 0 is moved on one way into the outer finalizer. Its inner region again has two states.
    for (const type of [1, 7]) {
        const it = guards(type, "input"),
            [a, b] = [it.add("temporary", type), it.add("temporary", type)],
            local = it.add("local", type);
        const [make, value] = it.make(type),
            use = slot => ({ kind: "call", instance: 0, inputs: [slot] });
        const inner = it.guard({
            body: [it.fail(1), { kind: "move", to: b, from: local }, use(b), it.fail(1)],
            last: [it.fail(0)],
        });
        const outer = it.guard({
            body: [it.fail(1), { kind: "move", to: a, from: 0 }, use(a), it.fail(1)],
            last: [make, { kind: "write", to: local, value }, inner],
        });
        const { finds, body } = it.run(outer, { kind: "return" });
        const first = outer.row.body[0].body[0].id,
            [again, , , last] = inner.row.body[0].body.map(({ id }) => id);
        assert.deepEqual(
            finds,
            type === 1
                ? []
                : [
                      [first, 0],
                      [again, 0],
                      [again, local],
                      [last, 0],
                  ]
                      .map(([at, slot]) => "FINISH02 " + at + " s" + slot)
                      .sort(),
        );
        compare(body, {}, "two groups inside of two groups");
    }
});

test("a handler that nothing reaches is not walked, and its error is there once", () => {
    const it = guards(1, "input"),
        region = it.guard({ body: [it.fail(0)], handler: [it.fail(2)] });
    const { answer, body } = it.run(region, { kind: "return" });
    assert.equal(client.fails(answer, region.handler[0].body[0].id), false);
    assert.equal(body.operations.length, 2);
    const other = guards(1, "input"),
        to = other.add("temporary", failure),
        rows = [{ kind: "throw", error: to }];
    const again = other.guard({
        body: [other.fail(1)],
        handler: [other.when([{ kind: "move", to, from: 0 }]), ...rows],
    });
    for (const row of again.handler[0].body[0].yes) {
        row.from = [again.error];
    }
    again.handler[0].body.splice(1, 0, { kind: "move", to, from: [again.error] });
    const { finds } = other.run(again, { kind: "return" });
    assert.deepEqual(finds, ["LOCAL01 " + again.handler[0].body[1].id + " s" + again.error]);
});

test("an error that a handler catches does not leave the function", () => {
    const summaries = client.createSummaries(7, known),
        make = operations => {
            const it = guards(0, "input");
            return { slots: it.slots, scopes: 6, operations: operations(it) };
        };
    const bodies = [
        it => it.throws(),
        it => [it.guard({ body: [it.fail(0)], handler: [] })],
        it => [it.guard({ body: [it.fail(0)], handler: [it.fail(1)] })],
        it => [it.guard({ body: [it.fail(0)], handler: [it.fail(0)] })],
        it => [it.guard({ body: [it.fail(1)], last: [it.fail(0)] })],
        it => [it.guard({ body: [it.fail(1)], handler: it.throws() })],
        it => [it.guard({ body: [it.fail(0)], last: [{ kind: "return" }] })],
    ];
    bodies.forEach(() => client.declare(summaries, true, false));
    bodies.forEach(
        (operations, instance) => client.giveBody(summaries, instance, build(client, known, make(operations))),
        known,
    );
    const effects = client.solveAll(summaries);
    // A handler counts as reached if anything in the body is called.
    assert.deepEqual(
        bodies.map((_, instance) => client.instanceFails(effects, instance)),
        [true, false, false, true, true, true, false],
    );
});

test("many edges into one finalizer stay within the work bound", () => {
    const most = 400_000,
        wide = guards(1, "input");
    const region = wide.guard({ body: count(1000, () => wide.fail(1)), last: [wide.fail(0)] });
    assert.equal(
        check({ slots: wide.slots, scopes: region.mark + 1, operations: [region] }, instances, most).stopped,
        false,
    );
});

test("nested finalizers preserve each distinct transfer within the work bound", () => {
    const nest = (depth, last) => {
        const it = guards(1, "input");
        let body = [it.fail(1)];
        for (let level = 0; level < depth; level += 1) {
            body = [it.guard({ body, last: last(it) })];
        }
        const program = { slots: it.slots, scopes: body[0].mark + 1, operations: [...body, { kind: "return" }] };
        return check(program, instances, 400_000).stopped;
    };
    assert.equal(
        nest(60, it => [it.fail(0)]),
        false,
    );
    assert.equal(
        nest(60, it => [it.fail(1)]),
        false,
    );
});

// Three fields have hooks, as does the whole receiver. The input ends once on either path.
function constructorPaths(make) {
    const it = guards(4);
    it.add("input", 1);
    const fill = field => {
        const [call, value] = it.make(1);
        return [call, { kind: "write", to: [0, field], value }];
    };
    const region = make(it, fill),
        operations = [{ kind: "begin", to: 0 }, region];
    const seen = {};
    compare({ building: true, slots: it.slots, scopes: region.mark + 1, operations }, seen, "shared constructor exit");
    assert.equal(seen.accepted, 1);
}

test("an inner throw ends the input once and only the fields that arrived", () => {
    // Fail before b or fill b, then enter the same inner finalizer. End c, then b only if it arrived.
    constructorPaths(({ guard, fail, throws }, fill) => {
        const inner = guard({ body: [{ kind: "return" }], last: [...fill(2), ...throws()] });
        return guard({ body: [fail(1), ...fill(1)], last: [inner] });
    });
});

test("a shared finalizer distinguishes an occupied replacement from a first arrival", () => {
    // On success b precedes c and the second b displaces its old value. On failure c precedes b.
    constructorPaths(({ guard, fail, throws }, fill) => {
        const inner = guard({ body: [{ kind: "return" }], last: [...fill(2), ...fill(1), ...throws()] });
        return guard({ body: [fail(1), ...fill(1)], last: [inner] });
    });
});

test("a displaced transfer still ends the whole receiver when the last field arrives", () => {
    // Failure before a leaves c and b. Success completes the receiver when the outer finalizer fills c.
    constructorPaths(({ guard, fail, throws }, fill) => {
        const inner = guard({ body: [fail(1), ...fill(0)], last: throws() });
        return guard({ body: [...fill(1), inner], last: fill(2) });
    });
});

test("a failure resumed through an inner finalizer displaces only a pending result", () => {
    const it = guards(1);
    it.add("input", 1);
    const inner = it.guard({ body: it.throws(), last: [it.fail(0)] });
    const outer = it.guard({ body: [it.fail(1), ...it.give()], last: [inner] });
    const seen = {};
    compare({ slots: it.slots, scopes: outer.mark + 1, operations: [outer] }, seen, "resumed failure");
    assert.equal(seen.accepted, 1);
});

test("a captured value is whole when the closure ends", () => {
    // Type 4 owns two parts. The capture is slot 0.
    const slots = [
        { kind: "capture", type: 4 },
        { kind: "temporary", type: 1 },
        { kind: "temporary", type: 1 },
        { kind: "temporary", type: 0 },
    ];
    const run = (operations, extra = {}) => check({ slots, operations, ...extra }, instances).finds;
    const move = { kind: "move", to: 1, from: [0, 1] },
        fill = { kind: "write", value: 2, to: [0, 1] };
    const make = instance => ({ kind: "call", to: 2, instance, inputs: [] });
    assert.deepEqual(run([move]), ["ARROW02 1 s0"]);
    assert.deepEqual(run([move, make(0), fill]), []);
    // The call can fail while the part is missing.
    assert.deepEqual(run([move, make(1), fill]), ["ARROW02 1 s0"]);
    assert.deepEqual(run([make(1), move, fill]), []);
    assert.deepEqual(
        run(
            [{ kind: "move", to: 1, from: [0] }].map(row => ({ ...row, to: 4 })),
            { slots: [...slots, { kind: "temporary", type: 4 }] },
        ),
        ["ARROW02 1 s0"],
    );
    // One arm leaves the hole.
    const arm = body => [{ kind: "scope", mark: body.mark, body: body.rows }];
    const choice = rows => [
        { kind: "set", to: 3 },
        move,
        { kind: "choose", test: 3, yes: arm({ mark: 1, rows: [make(0), fill] }), no: arm({ mark: 2, rows }) },
    ];
    assert.equal(run(choice([]), { scopes: 3 }).length, 1);
    assert.deepEqual(run(choice([make(0), fill]), { scopes: 3 }), []);
    assert.deepEqual(run([{ kind: "set", to: 3 }, move, { kind: "throw", error: 3 }]), ["ARROW02 2 s0"]);
});

// The sequence is slot 1 of scope 1, and a round has scope 2.
function visiting(...body) {
    const slots = [
        input,
        { kind: "kept", type: 1, scope: 1 },
        { kind: "temporary", type: 1 },
        { kind: "temporary", type: 1, scope: 2 },
    ];
    const step = { kind: "advance", to: 3, sequence: 1, end: [{ kind: "break", mark: 0 }] };
    const loop = { kind: "loop", mark: 0, step: [], body: [{ kind: "scope", mark: 2, body: [step, ...body] }] };
    return {
        slots,
        scopes: 3,
        loops: 1,
        operations: [
            { kind: "call", to: 2, instance: 0, inputs: [] },
            { kind: "scope", mark: 1, body: [{ kind: "write", value: 2, to: 1 }, loop] },
        ],
    };
}

test("a sequence that has ended or failed is not released again", () => {
    const body = visiting(),
        { finds, answer } = check(body, instances),
        facts = plain(answer, body),
        step = body.operations[1].body[1].body[0].body[0];
    assert.deepEqual(finds, []);
    assert.deepEqual(
        [facts.exit(1, step.id, "failed"), facts.exit(1, body.operations[1].body[1].id, "completed"), facts.flags],
        [[], [], []],
    );
    assert.deepEqual(
        facts.exit(2, step.id, "completed").map(({ place }) => place),
        [[3]],
    );
});

test("one flag tells after a break whether the sequence is still there", () => {
    const body = visiting({ kind: "choose", test: 0, yes: [{ kind: "break", mark: 0 }], no: [] }),
        seen = {};
    compare(body, seen, "a loop with a break");
    const { answer } = check(body, instances),
        { flags, exit } = plain(answer, body),
        step = body.operations[1].body[1].body[0].body[0];
    assert.equal(seen.accepted, 1);
    assert.deepEqual(
        flags
            .flatMap(({ changes }) =>
                changes.filter(({ operation }) => operation === step.id).map(({ value, way }) => [value, way]),
            )
            .sort(),
        [
            [false, "ended"],
            [false, "failed"],
            [true, "completed"],
        ],
    );
    assert.deepEqual(
        exit(1, body.operations[1].body[1].id, "completed").map(({ place, flag }) => [place, flag]),
        [[[1], 0]],
    );
});

test("only a completed store fills a name on the way to the handler", () => {
    const run = filled => {
        const slots = [local, { kind: "error", type: failure, scope: 2 }, temporary];
        const invoke = { kind: "call", instance: 1, inputs: [] };
        const store = { kind: "set", to: 0 };
        const read = { kind: "copy", to: 2, from: 0 };
        const body = {
            slots,
            scopes: 3,
            operations: [
                {
                    kind: "protect",
                    error: 1,
                    body: [{ kind: "scope", mark: 1, body: filled ? [store, invoke] : [invoke, store] }],
                    handler: [{ kind: "scope", mark: 2, body: [read] }],
                },
            ],
        };
        return check(body, instances).finds;
    };
    assert.deepEqual(run(true), []);
    assert.deepEqual(run(false), ["LOCAL01 3 s0"]);
});
