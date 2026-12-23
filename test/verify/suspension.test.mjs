import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";
import { build } from "./bodies.mjs";

const most = 0xffff_ffff, text = " ".repeat(20000);
const int = 0, task = 1, handle = 2, resource = 3, ticket = 4, mutex = 5, guard = 6, callable = 7, view = 8, holder = 9, borrower = 10, kept = 11;
const kinds = [["nothing"], ["release", "unreliable"], ["nothing", "tied"], ["release"], ["finish"], ["plain"], ["release", "guard"],
    ["release", "conceals"], ["plain", "tied", [int, "read"]], ["plain", "", [resource, "owned"], [resource, "owned"]], ["release", "conceals", [int, "read"]], ["release", "kept"]];
let client, types, effects;
before(async () => {
    client = await compileClient("test/verify/client.tsonic.ts");
    types = client.createTypes();
    for (const [duty, trait = "", ...fields] of kinds) {
        client.addType(types, duty, false, trait);
        for (const [type, content] of fields) client.addField(types, type, content);
    }
    const summaries = client.createSummaries(10);
    for (let i = 0; i < 20; i += 1) client.declare(summaries, true, false);
    effects = client.solveAll(summaries);
});

function label(position) {
    if (position === most) return "nowhere";
    if (position < 5000) return String(position);
    if (position < 10000) return "}" + (position - 5000);
    return position === 18000 ? "f" : position < 15000 ? "s" + (position - 10000) : "t" + (position - 15000);
}
const count = (length, make) => Array.from({ length }, (_, i) => make(i));
const findings = answer => count(client.findings(answer), i =>
    [client.codeAt(answer, i), label(client.foundAt(answer, i)), label(client.declaredAt(answer, i))].join(" ")).sort();
const answerOf = (body, role = "suspend") => client.check(build(client, types, body), effects, types, role, most, text);
const check = (body, role) => findings(answerOf(body, role));
function accepted(body, role) {
    const answer = answerOf(body, role);
    assert.deepEqual(findings(answer), []);
    assert.equal(client.accepted(answer), true);
    return answer;
}
const live = (answer, operation) => count(client.liveCount(answer, operation), i =>
    client.liveSlot(answer, operation, i) + (client.liveOwner(answer, operation, i) ? " owner" : "")).sort();
const exits = (answer, scope) => count(client.exits(answer, scope), i =>
    [client.exitOperation(answer, scope, i), client.exitWay(answer, scope, i), client.stepCount(client.exitSteps(answer, scope, i))].join(" ")).sort();

const input = (type, content = "owned") => ({ kind: "input", type, content }), local = (type, scope = 0) => ({ kind: "local", type, scope });
const temporary = (type, scope = 0) => ({ kind: "temporary", type, scope }), loan = (type, scope = 0) => ({ kind: "loan", type, scope });
const pending = scope => ({ kind: "pending", type: int, scope });
const call = (inputs, to = null) => ({ kind: "call", instance: 0, inputs, to }), copy = (to, from) => ({ kind: "copy", to, from });
const move = (to, from) => ({ kind: "move", to, from }), write = (to, value) => ({ kind: "write", to, value }), set = to => ({ kind: "set", to });
const wait = (taken, to = null) => ({ kind: "await", task: taken, to }), give = value => ({ kind: "yield", value }), start = { kind: "start" };
const scope = (mark, ...body) => ({ kind: "scope", mark, body });

test("a name that is used after a suspension has to be sendable, and the use is the site", () => {
    const body = (type, ...rest) => ({ slots: [input(type), temporary(task), temporary(int), temporary(type)], operations: [call([], 1), wait(1, 2), ...rest] });
    assert.deepEqual(check(body(handle, copy(3, 0), call([3]))), ["SEND01 2 s0"]);
    assert.deepEqual(check(body(handle)), []);
    assert.deepEqual(live(accepted(body(int, copy(3, 0), call([3]))), 1), ["0"]);
    assert.deepEqual(live(accepted(body(int)), 1), []);
});

test("a temporary lives across the suspension as soon as it is there", () => {
    const body = type => ({ slots: [input(type), temporary(task), temporary(int), temporary(type)], operations: [copy(3, 0), call([], 1), wait(1, 2), call([3])] });
    assert.deepEqual(check(body(handle)), ["SEND01 2 0"]);
    assert.deepEqual(live(accepted(body(int)), 2), ["3"]);
});

test("an owner with a release lives across every suspension until it is moved", () => {
    const body = { slots: [local(resource), temporary(resource), temporary(task), temporary(task), temporary(resource)],
        operations: [call([], 1), write(0, 1), call([], 2), wait(2), move(4, 0), call([4]), call([], 3), wait(3)] };
    const answer = accepted(body);
    assert.deepEqual(live(answer, 3), ["0 owner"]);
    assert.deepEqual(live(answer, 7), []);
});

test("an owner that has lost a part cannot reach a suspension", () => {
    const body = { slots: [input(holder), temporary(resource), temporary(task)], operations: [move(1, [0, 0]), call([1]), call([], 2), wait(2)] };
    assert.deepEqual(check(body), ["MOVE02 3 t180", "MOVE02 4 t180"]);
});

test("a use after two suspensions gives both, and a join has those of both arms", () => {
    const body = { slots: [input(int), temporary(int), temporary(task, 1), temporary(task, 2), temporary(int)], scopes: 3,
        operations: [copy(1, 0), { kind: "choose", test: 1, yes: [scope(1, call([], 2), wait(2))], no: [scope(2, call([], 3), wait(3))] }, copy(4, 0), call([4])] };
    const answer = accepted(body);
    assert.deepEqual([live(answer, 2), live(answer, 5)], [["0", "1"], ["0", "1"]]);
});

test("a store ends what was there before", () => {
    const body = { slots: [local(int), temporary(task), temporary(int)], operations: [set(0), call([], 1), wait(1), set(0), copy(2, 0), call([2])] };
    assert.deepEqual(live(accepted(body), 2), []);
});

test("a suspension breaks a loan of the caller, and a loan in the frame", () => {
    const lent = { slots: [input(int, "read"), temporary(task), temporary(int)], operations: [call([], 1), wait(1), copy(2, [0, "*"]), call([2])] };
    assert.deepEqual(check(lent), ["SUSPEND03 2 s0"]);
    const held = { slots: [local(int), loan(int), temporary(task)], operations: [set(0), { kind: "lend", to: 1, from: 0, access: "read" }, call([], 2), wait(2), call([1])] };
    assert.deepEqual(check(held), ["SUSPEND03 3 1"]);
    // The loan came inside of an owned input. So it is still there, but no other thread can have it.
    const inside = { slots: [input(view), temporary(task), temporary(int)], operations: [call([], 1), wait(1), copy(2, [0, 0, "*"]), call([2])] };
    assert.deepEqual(check(inside), ["SEND01 2 s0"]);
});

test("a loan of a temporary that is prepared for a call can wait, if nothing is lent in the temporary", () => {
    const lend = (to, from) => ({ kind: "lend", to, from, access: "read" });
    // use(made(), await step());
    const made = type => ({ slots: [temporary(type), loan(type), temporary(task)], operations: [call([], 0), lend(1, 0), call([], 2), wait(2), call([1])] });
    assert.deepEqual(live(accepted(made(int)), 3), ["0", "1"]);
    assert.deepEqual(check(made(handle)), ["SEND01 3 0"]);
    // A field of the temporary, and a loan that is passed on.
    const field = { slots: [temporary(holder), loan(resource), loan(resource), temporary(task)],
        operations: [call([], 0), lend(1, [0, 0]), lend(2, [1, "*"]), call([], 3), wait(3), call([2])] };
    accepted(field);
    // A name, by itself and through a loan that is passed on.
    const named = { slots: [local(int), loan(int), loan(int), temporary(task)], operations: [set(0), lend(1, 0), lend(2, [1, "*"]), call([], 3), wait(3), call([2])] };
    assert.deepEqual(check(named), ["SUSPEND03 4 2"]);
    // use((): int32 => 1, await step()); and with a function that borrows a name.
    const arrow = captures => ({ slots: [local(int), loan(int), temporary(borrower), loan(borrower), temporary(task)],
        operations: [set(0), ...captures.length ? [lend(1, 0)] : [], { kind: "close", to: 2, captures, closure: 0 }, lend(3, 2), call([], 4), wait(4), call([3])] });
    accepted(arrow([]));
    assert.deepEqual(check(arrow([[1, 0]])), ["SUSPEND03 5 2", "SUSPEND03 5 3"]);
});

// using g = m.lock(); and what comes then.
const locked = (slots, ...rest) => ({ slots: [local(mutex), temporary(mutex), loan(mutex), temporary(guard), local(guard), ...slots],
    operations: [call([], 1), write(0, 1), { kind: "lend", to: 2, from: 0, access: "read" }, { kind: "lock", to: 3, inputs: [2] }, write(4, 3), ...rest] });

test("a guard cannot live across a suspension, and its mutex cannot change", () => {
    assert.deepEqual(check(locked([]), ""), []);
    assert.deepEqual(check(locked([temporary(task)], call([], 5), wait(5))), ["SUSPEND03 6 s4"]);
    assert.deepEqual(check(locked([temporary(mutex)], call([], 5), write(0, 5)), ""), ["LOAN02 6 s4"]);
    assert.deepEqual(check(locked([temporary(mutex)], move(5, 0), call([5])), ""), ["LOAN02 5 s4"]);
});

test("the same lock cannot be taken twice", () => {
    const again = locked([loan(mutex), temporary(guard), local(guard)], { kind: "lend", to: 5, from: 0, access: "read" }, { kind: "lock", to: 6, inputs: [5] }, write(7, 6));
    assert.deepEqual(check(again, ""), ["LOCK02 s7 s4"]);
});

test("closing loses a value that has to be finished", () => {
    const body = { slots: [input(ticket), temporary(task), temporary(ticket)], operations: [call([], 1), wait(1), move(2, 0), call([2])] };
    assert.deepEqual(check(body), ["FINISH02 1 s0"]);
    const begun = { slots: [input(ticket), temporary(ticket)], operations: [start, move(1, 0), call([1])] };
    assert.deepEqual(check(begun), ["FINISH02 0 s0"]);
});

test("the body has an exit for closing beside the one for an error", () => {
    const body = { slots: [local(resource), temporary(resource), temporary(task)], operations: [call([], 1), write(0, 1), call([], 2), wait(2)] };
    assert.deepEqual(exits(accepted(body), 0), ["3 closed 1", "3 failed 1", "4 left 1"]);
});

// try { yield 1; } finally { … }, with more after it. The yield is operation 2.
const region = (last, rest, slots = []) => ({ slots: [temporary(int, 2), pending(1), temporary(int), ...slots], scopes: 4, loops: 1,
    operations: [start, { kind: "loop", mark: 0, step: [], body: [scope(1, { kind: "protect", body: [scope(2, set(0), give(0))], pending: 1, finalizer: [scope(3, ...last)] }),
        { kind: "break", mark: 0 }] }, ...rest] });

test("a body that is being closed cannot wait again", () => {
    assert.deepEqual(check(region([], [set(2), give(2)])), []);
    // The finalizer waits itself. Slot 3 belongs to its scope.
    assert.deepEqual(check(region([set(3), give(3)], [], [temporary(int, 3)])), ["CLOSE01 5 7"]);
    // The jump out of the finalizer goes on with the program.
    assert.deepEqual(check(region([{ kind: "break", mark: 0 }], [set(2), give(2)])), ["CLOSE01 11 6"]);
});

test("a handler is not entered when the body is closed", () => {
    const body = { slots: [temporary(task, 2), { kind: "error", type: int, scope: 3 }, temporary(task, 3)], scopes: 4,
        operations: [scope(1, { kind: "protect", body: [scope(2, call([], 0), wait(0))], error: 1, handler: [scope(3, call([], 2), wait(2))] })] };
    assert.deepEqual(check(body), []);
});

test("a release that can fail loses what is left behind it", () => {
    // const k = new Ticket(); { const t = start(); } move(k).end();
    const body = type => ({ slots: [local(ticket), temporary(ticket), local(type, 1), temporary(type, 1), temporary(ticket)], scopes: 2,
        operations: [call([], 1), write(0, 1), scope(1, call([], 3), write(2, 3)), move(4, 0), call([4])] });
    assert.deepEqual(check(body(resource, resource), ""), []);
    assert.deepEqual(check(body(task), ""), ["FINISH02 }4 s0"]);
    const plain = { slots: [local(resource), temporary(resource), local(task, 1), temporary(task, 1)], scopes: 2,
        operations: [call([], 1), write(0, 1), scope(1, call([], 3), write(2, 3))] };
    assert.deepEqual(exits(accepted(plain, ""), 0), ["3 released 1", "5 left 1"]);
});

test("after a return only the result is left for a release that fails", () => {
    const body = { slots: [{ kind: "result", type: resource }, local(task), temporary(task), temporary(resource)],
        operations: [call([], 2), write(1, 2), call([], 3), write(0, 3), { kind: "return" }] };
    assert.deepEqual(exits(accepted(body, ""), 0), ["4 left 1", "4 released 1"]);
});

test("shared storage cannot have a value that has to be finished", () => {
    const body = (type, storage) => ({ slots: [temporary(type), temporary(storage)], operations: [call([], 0), { kind: "share", to: 1, inputs: [0] }] });
    assert.deepEqual(check(body(resource, resource), ""), []);
    assert.deepEqual(check(body(ticket, kept), ""), ["FINISH02 1 f"]);
});

// Closure 0 is a value that lives across a suspension of instance 0, and calls the instances after that.
function group(bodies) {
    let whole = client.createGroup();
    const evidence = role => client.answersFor(text, types, role);
    for (const { id, body, role = "" } of bodies) {
        client.include(whole, build(client, types, body), typeof id === "string" ? client.closureAt(Number(id.slice(1))) : client.instanceAt(id), effects, evidence(role));
    }
    return findings(client.close(whole, evidence("")));
}
const calls = instance => ({ slots: [], operations: [{ kind: "call", instance, inputs: [], to: null }] });
const outside = external => ({ slots: [], operations: [set0, { kind: "outside", external, inputs: [] }] });
const set0 = { kind: "call", instance: 5, inputs: [], to: null };

test("a function can live across a suspension if nothing that it calls is tied to its thread", () => {
    const held = { slots: [local(callable), temporary(callable), temporary(task)], operations: [{ kind: "close", to: 1, closure: 0, captures: [] }, write(0, 1), call([], 2), wait(2)] };
    const first = { id: 0, body: held, role: "suspend" }, closure = { id: "#0", body: calls(1) };
    const chain = external => [{ id: 1, body: calls(2) }, { id: 2, body: outside(external) }];
    assert.deepEqual(group([first, closure, ...chain(1)]), []);
    assert.deepEqual(group([first, closure, ...chain(11)]), ["SEND01 s0 1"]);
    assert.deepEqual(group([...chain(11).reverse(), closure, first]), ["SEND01 s0 1"]);
    // Two bodies that call each other.
    assert.deepEqual(group([first, closure, { id: 1, body: calls(2) }, { id: 2, body: calls(1) }]), []);
    // Nobody knows what an input is.
    const passed = { slots: [input(callable), temporary(task)], operations: [call([], 1), wait(1)] };
    assert.deepEqual(group([{ id: 0, body: passed, role: "suspend" }]), ["SEND01 1 s0"]);
});

test("a thousand suspensions with a thousand locals keep only what is used later", () => {
    const body = size => ({
        slots: [...count(2 * size, i => i < size ? local(int) : temporary(int)), ...count(size + 5, () => temporary(int))],
        operations: [...count(size, i => [set(size + i), write(i, size + i)]).flat(), ...count(size, i => [set(2 * size + i), give(2 * size + i)]).flat(),
            ...count(5, i => copy(3 * size + i, [i * 7]))],
    });
    const answer = accepted(body(1000));
    for (const suspension of [2001, 3001, 3999]) assert.deepEqual(live(answer, suspension), ["0", "14", "21", "28", "7"]);
    // Each suspension looks at every slot that holds something.
    const enough = (size, work) => client.accepted(client.check(build(client, types, body(size)), effects, types, "suspend", work, text));
    assert.deepEqual([enough(250, 135_000), enough(1000, 2_100_000), enough(1000, 1_000_000)], [true, true, false]);
});
