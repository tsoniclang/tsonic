import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";
import { build, each, expected, generate } from "./bodies.mjs";

const most = 0xffff_ffff;
const text = " ".repeat(20000);
let client;
before(async () => { client = await compileClient("test/verify/client.tsonic.ts"); });

// Instances are { fails, completes }. A body that throws makes one fail.
function effectsOf(instances) {
    const summaries = client.createSummaries();
    for (const { completes } of instances) client.declare(summaries, completes);
    instances.forEach(({ fails }, instance) => {
        const operations = [{ kind: "set", to: 0 }];
        if (fails) operations.push({ kind: "throw", error: 0 });
        assert.equal(client.scanBody(summaries, instance, build(client, { slots: [{ kind: "temporary" }], operations })), true);
    });
    return client.solveAll(summaries);
}

function check(body, instances = [], work = most) {
    const answer = client.check(build(client, body), effectsOf(instances), work, text);
    const finds = [];
    for (let i = 0; i < client.findings(answer); i += 1) finds.push(client.foundAt(answer, i) + " " + client.declaredAt(answer, i));
    const result = { answer, stopped: client.stopped(answer), finds: finds.sort(), exits: null };
    if (!client.accepted(answer)) return result;
    result.exits = [];
    for (let scope = 0; scope < (body.scopes ?? 1); scope += 1) {
        for (let i = 0; i < client.exits(answer, scope); i += 1) {
            result.exits.push([scope, client.exitOperation(answer, scope, i), client.exitWay(answer, scope, i)].join(" "));
        }
    }
    result.exits.sort();
    return result;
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
    assert.deepEqual(check(body).finds, ["0 0", "1 0", "4 0"]);
});

test("a write of a refused value does not set the name", () => {
    // let y = y; return y;
    const body = {
        slots: [local, temporary, temporary],
        operations: [{ kind: "copy", to: 1, from: 0 }, { kind: "write", to: 0, value: 1 }, { kind: "copy", to: 2, from: 0 }],
    };
    assert.deepEqual(check(body).finds, ["0 0", "2 0"]);
});

test("a name is set after a choice only if both arms that go on have set it", () => {
    const arm = (...rest) => [{ kind: "set", to: 1 }, ...rest];
    const body = no => ({
        slots: [input, local, temporary, temporary],
        operations: [{ kind: "copy", to: 2, from: 0 }, { kind: "choose", test: 2, yes: arm(), no }, { kind: "copy", to: 3, from: 1 }],
    });
    assert.deepEqual(check(body([])).finds, ["3 1"]);
    assert.deepEqual(check(body(arm())).finds, []);
    assert.deepEqual(check(body([{ kind: "return" }])).finds, []);
});

test("a constant test makes one arm unreachable", () => {
    const body = test => ({
        slots: [local, temporary],
        operations: [{ kind: "fixed", test, yes: [{ kind: "set", to: 0 }], no: [{ kind: "copy", to: 1, from: 0 }] }, { kind: "copy", to: 1, from: 0 }],
    });
    assert.deepEqual(check(body(true)).finds, []);
    assert.deepEqual(check(body(false)).finds, ["1 0", "3 0"]);
});

test("a scope that is entered again starts empty", () => {
    // while (true) { let y; if (test) copy y; y = 1; }
    const body = {
        slots: [input, { kind: "local", scope: 1 }, { kind: "temporary", scope: 1 }], scopes: 2, loops: 1,
        operations: [{ kind: "loop", mark: 0, step: [], body: [{ kind: "scope", mark: 1, body: [
            { kind: "choose", test: 0, yes: [{ kind: "copy", to: 2, from: 1 }], no: [] }, { kind: "set", to: 1 },
        ] }] }],
    };
    assert.deepEqual(check(body).finds, ["0 1"]);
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
    assert.deepEqual(check(body([{ kind: "choose", test: 0, yes: [{ kind: "break", mark: 0 }], no: [] }])).finds, ["4 1"]);
});

test("a call that never returns ends the path, also if it cannot fail", () => {
    const body = { slots: [local, temporary], operations: [{ kind: "call", instance: 0 }, { kind: "copy", to: 1, from: 0 }] };
    assert.deepEqual(check(body, [{ fails: false, completes: false }]).finds, []);
    assert.deepEqual(check(body, [{ fails: true, completes: true }]).finds, ["1 0"]);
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
    bodies.forEach((operations, instance) => client.scanBody(summaries, instance, build(client, { slots: [temporary], operations })));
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

test("random bodies have the answer that the definition gives", () => {
    const instances = [{ fails: false, completes: true }, { fails: true, completes: true }, { fails: true, completes: false }];
    let accepted = 0, refused = 0, repeated = 0;
    for (let seed = 1; seed <= 3000; seed += 1) {
        const body = generate(seed, instances.length);
        const actual = check(body, instances);
        const wanted = expected(body, instances);
        assert.deepEqual(actual.finds, wanted.finds, "findings of seed " + seed);
        each(body.operations, row => { if (row.kind === "loop") repeated += 1; });
        if (wanted.finds.length !== 0) { refused += 1; continue; }
        accepted += 1;
        assert.deepEqual(actual.exits, wanted.exits, "exits of seed " + seed);
        for (const [id, [fails, completes]] of wanted.outcomes) {
            assert.equal(client.fails(actual.answer, id), fails, "seed " + seed + " operation " + id);
            assert.equal(client.completes(actual.answer, id), completes, "seed " + seed + " operation " + id);
        }
    }
    assert.ok(accepted > 300 && refused > 300 && repeated > 300, [accepted, refused, repeated].join(" "));
});
