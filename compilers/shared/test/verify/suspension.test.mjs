import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build, compileChecker } from "./bodies.mjs";

const most = 0xffff_ffff,
    text = " ".repeat(20000);
const int = 0,
    task = 1,
    handle = 2,
    resource = 3,
    ticket = 4,
    callable = 5,
    view = 6,
    holder = 7,
    borrower = 8;
const kinds = [
    ["nothing"],
    ["release", "unreliable"],
    ["nothing", "tied"],
    ["release"],
    ["finish"],
    ["release", "conceals"],
    ["plain", "tied", [int, "read"]],
    ["plain", "", [resource, "owned"], [resource, "owned"]],
    ["release", "conceals", [int, "read"]],
];
let client, types, effects;
before(async () => {
    client = await compileChecker();
    types = client.createTypes();
    for (const [duty, trait = "", ...fields] of kinds) {
        client.addType(types, duty, false, trait);
        for (const [type, content] of fields) {
            client.addField(types, type, content);
        }
    }
    const summaries = client.createSummaries(10, types);
    // Instance 9 never completes.
    for (let i = 0; i < 20; i += 1) {
        client.declare(summaries, i !== 9, false);
    }
    effects = client.solveAll(summaries);
});

function label(position) {
    if (position === most) {
        return "nowhere";
    }
    if (position < 5000) {
        return String(position);
    }
    if (position < 10000) {
        return "}" + (position - 5000);
    }
    return position === 18000 ? "f" : position < 15000 ? "s" + (position - 10000) : "t" + (position - 15000);
}
const count = (length, make) => Array.from({ length }, (_, i) => make(i));
const findings = answer =>
    count(client.findings(answer), i =>
        [client.codeAt(answer, i), label(client.foundAt(answer, i)), label(client.declaredAt(answer, i))].join(" "),
    ).sort();
const answerOf = (body, role = "suspend") =>
    client.check(build(client, types, body), effects, client.answersFor(text, types, role), most);
const check = (body, role) => findings(answerOf(body, role));
function accepted(body, role) {
    const answer = answerOf(body, role);
    assert.deepEqual(findings(answer), []);
    assert.equal(client.accepted(answer), true);
    return answer;
}
const live = (answer, operation) =>
    count(
        client.liveCount(answer, operation),
        i => client.liveSlot(answer, operation, i) + (client.liveOwner(answer, operation, i) ? " owner" : ""),
    ).sort();
const exits = (answer, scope) =>
    count(client.exits(answer, scope), i =>
        [
            client.exitOperation(answer, scope, i),
            client.exitWay(answer, scope, i),
            client.stepCount(client.exitSteps(answer, scope, i)),
        ].join(" "),
    ).sort();

const input = (type, content = "owned") => ({ kind: "input", type, content }),
    local = (type, scope = 0) => ({ kind: "local", type, scope });
const temporary = (type, scope = 0) => ({ kind: "temporary", type, scope }),
    loan = (type, scope = 0) => ({ kind: "loan", type, scope });
const pending = scope => ({ kind: "pending", type: int, scope });
const call = (inputs, to = null) => ({ kind: "call", instance: 0, inputs, to }),
    copy = (to, from) => ({ kind: "copy", to, from });
const move = (to, from) => ({ kind: "move", to, from }),
    write = (to, value) => ({ kind: "write", to, value }),
    set = to => ({ kind: "set", to });
const wait = (taken, to = null) => ({ kind: "await", task: taken, to }),
    give = value => ({ kind: "yield", value }),
    start = { kind: "start" };
const scope = (mark, ...body) => ({ kind: "scope", mark, body });

test("a name lives across a suspension if it is used later, whatever its type is", () => {
    const body = (type, ...rest) => ({
        slots: [input(type), temporary(task), temporary(int), temporary(type)],
        operations: [call([], 1), wait(1, 2), ...rest],
    });
    assert.deepEqual(live(accepted(body(handle, copy(3, 0), call([3]))), 1), ["0"]);
    assert.deepEqual(live(accepted(body(handle)), 1), []);
    assert.deepEqual(live(accepted(body(int, copy(3, 0), call([3]))), 1), ["0"]);
    assert.deepEqual(live(accepted(body(int)), 1), []);
});

test("a temporary with a later use lives across the suspension", () => {
    const body = type => ({
        slots: [input(type), temporary(task), temporary(int), temporary(type)],
        operations: [copy(3, 0), call([], 1), wait(1, 2), call([3])],
    });
    for (const type of [handle, int]) {
        assert.deepEqual(live(accepted(body(type)), 2), ["3"]);
    }
});

test("a temporary without another read only needs storage for its cleanup", () => {
    const body = type => ({
        slots: [temporary(type), temporary(task)],
        operations: [call([], 0), call([], 1), wait(1)],
    });
    assert.deepEqual(live(accepted(body(int)), 2), []);
    assert.deepEqual(live(accepted(body(resource)), 2), ["0 owner"]);
});

test("an owner with a release lives across every suspension until it is moved", () => {
    const body = {
        slots: [local(resource), temporary(resource), temporary(task), temporary(task), temporary(resource)],
        operations: [call([], 1), write(0, 1), call([], 2), wait(2), move(4, 0), call([4]), call([], 3), wait(3)],
    };
    const answer = accepted(body);
    assert.deepEqual(live(answer, 3), ["0 owner"]);
    assert.deepEqual(live(answer, 7), []);
});

test("the end of one value between two suspensions leaves the others alive", () => {
    const body = {
        slots: [input(handle), temporary(handle), temporary(handle), temporary(task), temporary(task), temporary(task)],
        operations: [
            copy(1, 0),
            copy(2, 0),
            call([], 3),
            wait(3),
            call([1]),
            call([], 4),
            wait(4),
            call([], 5),
            wait(5),
            call([2]),
        ],
    };
    const answer = accepted(body);
    assert.deepEqual(
        [3, 6, 8].map(at => live(answer, at)),
        [["1", "2"], ["2"], ["2"]],
    );
});

test("an owner that has lost a part cannot reach a suspension", () => {
    const body = {
        slots: [input(holder), temporary(resource), temporary(task)],
        operations: [move(1, [0, 0]), call([1]), call([], 2), wait(2)],
    };
    assert.deepEqual(check(body), [`MOVE02 3 t${holder * 20}`, `MOVE02 4 t${holder * 20}`]);
});

test("a use after two suspensions gives both, and a join has those of both arms", () => {
    const body = {
        slots: [input(int), temporary(int), temporary(task, 1), temporary(task, 2), temporary(int)],
        scopes: 3,
        operations: [
            copy(1, 0),
            { kind: "choose", test: 1, yes: [scope(1, call([], 2), wait(2))], no: [scope(2, call([], 3), wait(3))] },
            copy(4, 0),
            call([4]),
        ],
    };
    const answer = accepted(body);
    assert.deepEqual([live(answer, 2), live(answer, 5)], [["0"], ["0"]]);
});

test("a store ends what was there before", () => {
    const body = {
        slots: [local(int), temporary(task), temporary(int)],
        operations: [set(0), call([], 1), wait(1), set(0), copy(2, 0), call([2])],
    };
    assert.deepEqual(live(accepted(body), 2), []);
});

test("a suspension breaks a caller loan but keeps the local and its pending loan", () => {
    const lent = {
        slots: [input(int, "read"), temporary(task), temporary(int)],
        operations: [call([], 1), wait(1), copy(2, [0, "*"]), call([2])],
    };
    assert.deepEqual(check(lent), ["SUSPEND03 2 s0"]);
    const held = {
        slots: [local(int), loan(int), temporary(task)],
        operations: [set(0), { kind: "lend", to: 1, from: 0, access: "read" }, call([], 2), wait(2), call([1])],
    };
    assert.deepEqual(live(accepted(held), 3), ["0", "1"]);
    // The loan came inside of an owned input. So the body keeps the input, and its type shows the loan.
    const inside = {
        slots: [input(view), temporary(task), temporary(int)],
        operations: [call([], 1), wait(1), copy(2, [0, 0, "*"]), call([2])],
    };
    assert.deepEqual(check(inside, "wait"), ["ORIGIN02 s0 1"]);
});

test("a pending argument can wait while its whole backing stays in the frame", () => {
    const lend = (to, from) => ({ kind: "lend", to, from, access: "read" });
    // use(made(), await step());
    const made = type => ({
        slots: [temporary(type), loan(type), temporary(task)],
        operations: [call([], 0), lend(1, 0), call([], 2), wait(2), call([1])],
    });
    for (const type of [int, handle]) {
        assert.deepEqual(live(accepted(made(type)), 3), ["0", "1"]);
    }
    // A field of the temporary, and a loan that is passed on.
    const field = {
        slots: [temporary(holder), loan(resource), loan(resource), temporary(task)],
        operations: [call([], 0), lend(1, [0, 0]), lend(2, [1, "*"]), call([], 3), wait(3), call([2])],
    };
    accepted(field);
    // A name, by itself and through a loan that is passed on.
    const named = {
        slots: [local(int), loan(int), loan(int), temporary(task)],
        operations: [set(0), lend(1, 0), lend(2, [1, "*"]), call([], 3), wait(3), call([2])],
    };
    accepted(named);
    const fromCaller = {
        slots: [input(int, "read"), loan(int), loan(int), temporary(task)],
        operations: [lend(1, [0, "*"]), lend(2, [1, "*"]), call([], 3), wait(3), call([2])],
    };
    assert.deepEqual(check(fromCaller), ["SUSPEND03 3 1"]);
    // use((): int32 => 1, await step()); and with a function that borrows a name.
    const arrow = captures => ({
        slots: [local(int), loan(int), temporary(borrower), loan(borrower), temporary(task)],
        operations: [
            set(0),
            ...(captures.length ? [lend(1, 0)] : []),
            { kind: "close", to: 2, captures, closure: 0 },
            lend(3, 2),
            call([], 4),
            wait(4),
            call([3]),
        ],
    });
    accepted(arrow([]));
    accepted(arrow([[1, 0]]));
    const captured = {
        slots: [input(int, "read"), loan(int), temporary(borrower), loan(borrower), temporary(task)],
        operations: [
            lend(1, [0, "*"]),
            { kind: "close", to: 2, captures: [[1, [0, "*"]]], closure: 0 },
            lend(3, 2),
            call([], 4),
            wait(4),
            call([3]),
        ],
    };
    assert.deepEqual(check(captured), ["SUSPEND03 4 1", "SUSPEND03 4 2"]);
});

test("closing loses a value that has to be finished", () => {
    const body = {
        slots: [input(ticket), temporary(task), temporary(ticket)],
        operations: [call([], 1), wait(1), move(2, 0), call([2])],
    };
    assert.deepEqual(check(body), ["FINISH02 1 s0"]);
    const begun = { slots: [input(ticket), temporary(ticket)], operations: [start, move(1, 0), call([1])] };
    assert.deepEqual(check(begun), ["FINISH02 0 s0"]);
});

test("the body has an exit for closing beside the one for an error", () => {
    const body = {
        slots: [local(resource), temporary(resource), temporary(task)],
        operations: [call([], 1), write(0, 1), call([], 2), wait(2)],
    };
    // Closing owns the outstanding task. Its failed end still owes the resource.
    assert.deepEqual(exits(accepted(body), 0), ["3 closed 1", "3 failed 1", "3 released 1", "4 left 1"]);
});

// try { yield 1; } finally { … }, with more after it. The yield is operation 2.
const region = (last, rest, slots = []) => ({
    slots: [temporary(int, 2), pending(1), temporary(int), ...slots],
    scopes: 4,
    loops: 1,
    operations: [
        start,
        {
            kind: "loop",
            mark: 0,
            step: [],
            body: [
                scope(1, {
                    kind: "protect",
                    body: [scope(2, set(0), give(0))],
                    pending: 1,
                    finalizer: [scope(3, ...last)],
                }),
                { kind: "break", mark: 0 },
            ],
        },
        ...rest,
    ],
});

test("a body that is being closed cannot wait again", () => {
    assert.deepEqual(check(region([], [set(2), give(2)])), []);
    // The finalizer waits itself. Slot 3 belongs to its scope.
    assert.deepEqual(check(region([set(3), give(3)], [], [temporary(int, 3)])), ["CLOSE01 5 7"]);
    // The jump out of the finalizer goes on with the program.
    assert.deepEqual(check(region([{ kind: "break", mark: 0 }], [set(2), give(2)])), ["CLOSE01 11 6"]);
});

test("a handler is not entered when the body is closed", () => {
    const body = {
        slots: [temporary(task, 2), { kind: "error", type: int, scope: 3 }, temporary(task, 3)],
        scopes: 4,
        operations: [
            scope(1, {
                kind: "protect",
                body: [scope(2, call([], 0), wait(0))],
                error: 1,
                handler: [scope(3, call([], 2), wait(2))],
            }),
        ],
    };
    assert.deepEqual(check(body), []);
});

test("an error that waits for a finalizer needs storage even when an unused caught error does not", () => {
    const liveAtWait = (pending, used) => {
        const cut = wait(2);
        const body = [scope(2, set(0), { kind: "throw", error: 0 })];
        const after = [scope(3, call([], 2), cut, ...(used ? [copy(3, 1), call([3])] : []))];
        const region = pending ? { pending: 1, finalizer: after } : { error: 1, handler: after };
        const slots = [
            temporary(int, 2),
            { kind: "error", type: int, scope: 3 },
            temporary(task, 3),
            temporary(int, 3),
        ];
        if (pending) {
            slots[1] = temporary(int, 1);
        }
        const answer = accepted({ slots, scopes: 4, operations: [scope(1, { kind: "protect", body, ...region })] });
        return live(answer, cut.id);
    };
    assert.deepEqual(liveAtWait(true, false), ["1"]);
    assert.deepEqual(liveAtWait(false, true), ["1"]);
    assert.deepEqual(liveAtWait(false, false), []);
});

test("a release that can fail loses what is left behind it", () => {
    // const k = new Ticket(); { const t = start(); } move(k).end();
    const body = type => ({
        slots: [local(ticket), temporary(ticket), local(type, 1), temporary(type, 1), temporary(ticket)],
        scopes: 2,
        operations: [call([], 1), write(0, 1), scope(1, call([], 3), write(2, 3)), move(4, 0), call([4])],
    });
    assert.deepEqual(check(body(resource, resource), ""), []);
    assert.deepEqual(check(body(task), ""), ["FINISH02 }4 s0"]);
    const plain = {
        slots: [local(resource), temporary(resource), local(task, 1), temporary(task, 1)],
        scopes: 2,
        operations: [call([], 1), write(0, 1), scope(1, call([], 3), write(2, 3))],
    };
    assert.deepEqual(exits(accepted(plain, ""), 0), ["3 released 1", "5 left 1"]);
});

test("after a return only the result is left for a release that fails", () => {
    const body = {
        slots: [{ kind: "result", type: resource }, local(task), temporary(task), temporary(resource)],
        operations: [call([], 2), write(1, 2), call([], 3), write(0, 3), { kind: "return" }],
    };
    assert.deepEqual(exits(accepted(body, ""), 0), ["4 left 1", "4 released 1"]);
});

test("only the scope of the result releases it if a release fails after a return two scopes deeper", () => {
    // { { const t = start(); return new Resource(); } }
    const body = {
        slots: [{ kind: "result", type: resource }, local(task, 2), temporary(task, 2), temporary(resource, 2)],
        scopes: 3,
        operations: [scope(1, scope(2, call([], 2), write(1, 2), call([], 3), write(0, 3), { kind: "return" }))],
    };
    const answer = accepted(body, "");
    // Both departures cross all three scopes. The failed end is spent.
    assert.deepEqual(
        [2, 1, 0].map(at => exits(answer, at)),
        [
            ["4 left 1", "4 released 0"],
            ["4 left 0", "4 released 0"],
            ["4 left 0", "4 released 1"],
        ],
    );
});

test("the error of a release waits for the finalizer around it", () => {
    // try { const t = start(); } finally { }
    const body = {
        slots: [local(task, 2), temporary(task, 2), pending(1)],
        scopes: 4,
        operations: [
            scope(1, {
                kind: "protect",
                body: [scope(2, call([], 1), write(0, 1))],
                pending: 2,
                finalizer: [scope(3)],
            }),
        ],
    };
    const answer = accepted(body, ""),
        at = body.operations[0].body[0].id;
    // Success and failure both enter the finalizer, each with its own reason.
    const waits = count(
        client.waitCount(answer, at),
        i => client.waitOperation(answer, at, i) + " " + client.waitWay(answer, at, i),
    );
    assert.deepEqual(waits.sort(), ["1 released", "2 completed"]);
});

// The bodies, and those that must be able to run in any thread, each asked for at 10,100.
function group(bodies, needs = []) {
    let whole = client.createGroup();
    const evidence = role => client.answersFor(text, types, role);
    const named = id => (typeof id === "string" ? client.closureAt(Number(id.slice(1))) : client.instanceAt(id));
    for (const { id, body, role = "" } of bodies) {
        client.include(whole, build(client, types, body), named(id), effects, evidence(role));
    }
    for (const id of needs) {
        client.need(whole, evidence(""), 10100, named(id));
    }
    return findings(client.close(whole, evidence("")));
}
const calls = instance => ({ slots: [], operations: [{ kind: "call", instance, inputs: [], to: null }] });
const outside = external => ({ slots: [], operations: [set0, { kind: "outside", external, inputs: [] }] });
const set0 = { kind: "call", instance: 5, inputs: [], to: null };

test("a body is tied to its thread through the bodies that it calls, in any order", () => {
    const closure = { id: "#0", body: calls(1) },
        chain = external => [
            { id: 1, body: calls(2) },
            { id: 2, body: outside(external) },
        ];
    assert.deepEqual(group([closure, ...chain(1)], ["#0"]), []);
    assert.deepEqual(group([closure, ...chain(11)], ["#0"]), ["SEND01 s100 1"]);
    assert.deepEqual(group([...chain(11).reverse(), closure], ["#0"]), ["SEND01 s100 1"]);
    assert.deepEqual(group([closure, ...chain(11)]), []);
    // Two bodies that call each other.
    assert.deepEqual(group([closure, { id: 1, body: calls(2) }, { id: 2, body: calls(1) }], ["#0"]), []);
});

test("the last operation of a body is a call like the others", () => {
    const last = { ...calls(9), open: true };
    for (const [external, found] of [
        [1, []],
        [11, ["SEND01 s100 1"]],
    ]) {
        assert.deepEqual(
            group(
                [
                    { id: "#0", body: last },
                    { id: 9, body: outside(external) },
                ],
                ["#0"],
            ),
            found,
        );
    }
});

test("a function can live across a suspension, also if what it calls is tied to its thread", () => {
    const held = {
        slots: [local(callable), temporary(callable), temporary(task)],
        operations: [{ kind: "close", to: 1, closure: 0, captures: [] }, write(0, 1), call([], 2), wait(2)],
    };
    assert.deepEqual(
        group([
            { id: 0, body: held, role: "wait" },
            { id: "#0", body: outside(11) },
        ]),
        [],
    );
    const passed = { slots: [input(callable), temporary(task)], operations: [call([], 1), wait(1)] };
    assert.deepEqual(live(accepted(passed, "wait"), 1), ["0 owner"]);
});

test("a thousand suspensions with a thousand locals keep only what is used later", () => {
    const body = size => ({
        slots: [
            ...count(2 * size, i => (i < size ? local(int) : temporary(int))),
            ...count(size + 5, () => temporary(int)),
        ],
        operations: [
            ...count(size, i => [set(size + i), write(i, size + i)]).flat(),
            ...count(size, i => [set(2 * size + i), give(2 * size + i)]).flat(),
            ...count(5, i => copy(3 * size + i, [i * 7])),
        ],
    });
    const answer = accepted(body(1000));
    for (const suspension of [2001, 3001, 3999]) {
        assert.deepEqual(live(answer, suspension), ["0", "14", "21", "28", "7"]);
    }
    // Each suspension looks at every slot that holds something.
    const enough = (size, work) =>
        client.accepted(
            client.check(build(client, types, body(size)), effects, client.answersFor(text, types, "suspend"), work),
        );
    assert.deepEqual([enough(250, 135_000), enough(1000, 2_100_000), enough(1000, 1_000_000)], [true, true, false]);
});

test("a never requested producer releases owned inputs but cannot abandon a finish duty", () => {
    const producer = type => ({ slots: [input(type), temporary(type)], operations: [start, move(1, 0), call([1])] });
    const answer = accepted(producer(resource));
    assert.ok(exits(answer, 0).includes("0 closed 1"));
    assert.deepEqual(check(producer(ticket)), ["FINISH02 0 s0"]);
});

test("the owning frame alone can preserve an argument across delivery", () => {
    const body = from => ({
        slots: [input(int, "read"), temporary(int), loan(int), temporary(task)],
        operations: [set(1), { kind: "lend", to: 2, from, access: "read" }, call([], 3), wait(3), call([2])],
    });
    assert.deepEqual(live(accepted(body(1)), 3), ["1", "2"]);
    // The read at operation 1 reborrows input s0. It would keep that input past delivery.
    assert.deepEqual(check(body([0, "*"])), ["SUSPEND03 3 1"]);
});
