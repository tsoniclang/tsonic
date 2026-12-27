import assert from "node:assert/strict";
import { test } from "node:test";

// The oracle walks concrete configurations, including the actual return stack.
// Its small finite store is an array of origin ids. Zero denotes a vacant place.
// Observation keys contain the place as well as the origin, so a swap is visible.
const key = (slot, value) => 4 * slot + value;
const initial = [1, 2, 3];
const empty = { point: 0, values: initial, stack: [] };

function observations() {
    const points = new Map();
    function visit({ point, values }) {
        if (!points.has(point)) points.set(point, { facts: new Set(), pairs: new Set() });
        const { facts, pairs } = points.get(point);
        values.forEach((value, slot) => facts.add(key(slot, value)));
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
            pairs.add([key(a, values[a]), key(b, values[b])].join(","));
        }
    }
    return { points, visit, recipients: new Set(), ends: new Set() };
}

function execute(step, reverse = false) {
    const result = observations(), visited = new Set(), work = [empty];
    while (work.length) {
        const state = reverse ? work.pop() : work.shift();
        const seen = JSON.stringify(state);
        if (visited.has(seen)) continue;
        visited.add(seen);
        result.visit(state);
        for (const next of step(state)) {
            if (next.end !== undefined) result.ends.add([state.point, next.end].join(","));
            if (next.recipient !== undefined) {
                result.recipients.add([next.recipient, ...next.values].join(","));
            } else {
                work.push({ point: next.point, values: next.values, stack: next.stack ?? state.stack });
            }
        }
    }
    return { points: result.points, recipients: result.recipients, ends: result.ends };
}

// Two branches, a repeatable simultaneous assignment, then one of two callers
// of an outer finalizer. The inner finalizer restores the outer pending reason.
// The failure arm drops the owner before entering the same cleanup.
function* rounds({ point, values, stack }, duplicate = false) {
    const [a, b, c] = values;
    switch (point) {
        case 0:
            yield { point: 1, values };
            yield { point: 1, values: [b, duplicate ? b : a, c] };
            break;
        case 1:
            yield { point: 2, values: [b, a, c] };
            yield { point: 3, values, stack: [7] };
            yield { point: 3, values: [a, b, 0], stack: [8], end: c };
            break;
        case 2:
            yield { point: 1, values };
            break;
        case 3:
            yield { point: 4, values, stack: [...stack, 6] };
            break;
        case 4:
            yield { point: 5, values: [b, a, c] };
            break;
        case 5:
        case 6:
            yield { point: stack.at(-1), values, stack: stack.slice(0, -1) };
            break;
        case 7:
            yield { recipient: "caller", values };
            break;
        case 8:
            yield { recipient: "handler", values };
            break;
        default:
            assert.fail("unrecognized program point " + point);
    }
}

test("two simultaneous grants keep their order on entry, back edges and matching returns", () => {
    for (const duplicate of [false, true]) {
        const step = state => rounds(state, duplicate);
        const result = execute(step);
        assert.deepEqual(execute(step, true), result);
        assert.equal(result.points.size, 9);
        for (let point = 1; point <= 8; point++) {
            const { facts, pairs } = result.points.get(point);
            assert.ok(facts.has(key(0, 1)) && facts.has(key(1, 1)));
            assert.ok(pairs.has("1,6") && pairs.has("2,5"));
            assert.equal(pairs.has("1,5"), false);
            assert.equal(pairs.has("2,6"), duplicate);
            assert.equal(facts.has(key(2, 0)), point >= 3 && point !== 7);
            assert.equal(facts.has(key(2, 3)), point !== 8);
        }
        assert.deepEqual(result.ends, new Set(["1,3"]));
        const expected = ["caller,1,2,3", "caller,2,1,3", "handler,1,2,0", "handler,2,1,0"];
        if (duplicate) expected.push("caller,2,2,3", "handler,2,2,0");
        assert.deepEqual(result.recipients, new Set(expected));
    }
});

// Interpret the source of the Ticket example. Each word gives the outcome
// of one round. End of the word is more() == false.
function ticket(word) {
    const events = [];
    let recipient = "caller";
    try {
        for (const event of word) {
            events.push("check");
            if (event === "call failure") throw Error("caller error");
            events.push("take request");
            if (event === "close") {
                events.push("end request");
                recipient = "closer";
                break;
            }
            events.push("deliver");
            if (event === "failed delivery") throw Error("caller error");
        }
    } catch (error) {
        recipient = error.message;
    } finally {
        events.push("record", "end ticket");
    }
    return [...events, recipient];
}

test("a wait owns the outstanding request only until delivery or close", () => {
    for (let rounds = 0; rounds <= 3; rounds++) {
        const input = Array(rounds).fill("success");
        const prefix = input.flatMap(() => ["check", "take request", "deliver"]);
        assert.deepEqual(ticket(input), [...prefix, "record", "end ticket", "caller"]);
        for (const [last, during, to] of [
            ["call failure", [], "caller error"],
            ["failed delivery", ["take request", "deliver"], "caller error"],
            ["close", ["take request", "end request"], "closer"],
        ]) {
            assert.deepEqual(ticket([...input, last]), [...prefix, "check", ...during, "record", "end ticket", to]);
        }
    }
});

// Remove before calling the hook. Failure consumes the same part as success.
// Replacing a field does not change its arrival rank.
function dispose(events, arrivals, failures) {
    let failure;
    while (arrivals.length) {
        const name = arrivals.pop();
        events.push(name);
        if (failures.has(name)) failure = name;
    }
    return failure;
}

test("reverse acquisition and committed replacement survive failures of ends", () => {
    for (const [first, last] of [["x", "y"], ["y", "x"]]) {
        for (let mask = 0; mask < 8; mask++) {
            const events = [], arrivals = [first, last];
            const failures = new Set(["old", "x", "y"].filter((_, i) => mask & (1 << i)));
            const old = dispose(events, ["old"], failures);
            events.push("install " + first);
            const result = dispose(events, arrivals, failures) ?? old;
            assert.deepEqual(events, ["old", "install " + first, last, first]);
            assert.equal(result, [first, last, "old"].find(name => failures.has(name)));
        }
    }
});

test("unread items, displaced returns and nested entries have a single recipient or end", () => {
    for (const claimed of [false, true]) {
        const owners = ["input"], events = [];
        owners.push("offered");
        if (claimed) events.push("caller takes " + owners.pop());
        dispose(events, owners, new Set(["offered"]));
        assert.deepEqual(events, [claimed ? "caller takes offered" : "offered", "input"]);
    }
    for (const pending of ["result", "receiver"]) {
        const events = [];
        const failed = dispose(events, ["old key", "old value", "key", "value", "child"], new Set(["value", "old key"]));
        if (failed && pending === "result") events.push("lose result");
        events.push("handler " + failed);
        if (pending === "receiver") events.push("finish receiver");
        const tail = pending === "result" ? ["lose result", "handler old key"] : ["handler old key", "finish receiver"];
        assert.deepEqual(events, ["child", "value", "key", "old value", "old key", ...tail]);
    }
});

import { compileClient } from "../../../bootstrap/client.mjs";

const client = compileClient("test/verify/random/observations.tsonic.ts");

function readPoint(api, table, point) {
    const facts = new Set(), pairs = new Set();
    for (let i = 0; i < api.singles(table, point); i++) {
        const value = api.single(table, point, i);
        assert.ok(api.observed(table, point, value));
        facts.add(value);
    }
    for (let i = 0; i < api.pairs(table, point); i++) {
        const a = api.left(table, point, i), b = api.right(table, point, i);
        assert.ok(api.paired(table, point, a, b));
        pairs.add([a, b].join(","));
    }
    assert.equal(facts.size, api.singles(table, point));
    assert.equal(pairs.size, api.pairs(table, point));
    return { facts, pairs };
}

// Propagate one requested pair at a time. Every other comparison at this
// point is independent. The concrete interpreter above has no such split.
function solve(api, duplicate, lifo) {
    const data = api.observations(), work = [];
    const send = (p, a, b) => {
        if (api.together(data, p, a, b)) work.push([p, a, b]);
    };
    for (const [a, b] of [[1, 6], [6, 11], [11, 1]]) send(0, a, b);
    const swap = v => v < 4 ? v + 4 : v < 8 ? v - 4 : v;
    const lose = v => v === 11 ? 8 : v;
    while (work.length) {
        const [p, a, b] = lifo ? work.pop() : work.shift();
        switch (p) {
            case 0:
                send(1, a, b);
                if (duplicate) {
                    send(1, 2, 6);
                    send(1, 6, 11);
                    send(1, 11, 2);
                } else send(1, swap(b), swap(a));
                break;
            case 1:
                send(2, swap(b), swap(a));
                send(3, a, b);
                send(3, lose(a), lose(b));
                break;
            case 2: send(1, a, b); break;
            case 3: send(4, a, b); break;
            case 4: send(5, swap(b), swap(a)); break;
            case 5: send(6, a, b); break;
            case 6:
                if (a !== 8 && b !== 8) send(7, a, b);
                if (a !== 11 && b !== 11) send(8, a, b);
                break;
        }
    }
    return data;
}

test("out-of-order comparison answers leave the intervening points unreached", async () => {
    const api = await client, table = api.observations();
    assert.equal(api.together(table, 257, 0, 7), true);
    assert.equal(api.reached(table, 0), false);
    assert.equal(api.reached(table, 256), false);
    assert.equal(api.paired(table, 256, 0, 7), false);
    assert.throws(() => api.pairs(table, 256));
    assert.equal(api.enter(table, 256), true);
    assert.equal(api.pairs(table, 256), 0);
    assert.equal(api.singles(table, 256), 0);
    assert.equal(api.enter(table, 257), false);
    assert.equal(api.together(table, 0, 7, 0), true);
    assert.equal(api.paired(table, 257, 0, 7), true);
    assert.equal(api.paired(table, 257, 7, 0), false);
    assert.equal(api.observed(table, 256, 0), false);
});

test("flow joins only pairs propagated together in either work order", async () => {
    const api = await client;
    for (const duplicate of [true, false]) {
        const expected = execute(state => rounds(state, duplicate));
        for (const lifo of [true, false]) {
            const table = solve(api, duplicate, lifo);
            for (const [p, point] of expected.points) {
                assert.ok(api.reached(table, p));
                assert.deepEqual(readPoint(api, table, p), point);
            }
            assert.equal(api.reached(table, 9), false);
            assert.equal(api.enter(table, 9), true);
            assert.equal(api.enter(table, 9), false);
            assert.equal(api.observed(table, 9, 0), false);
            assert.equal(api.observe(table, 9, 0), true);
            assert.equal(api.observe(table, 9, 0), false);
            assert.equal(api.paired(table, 9, 0, 0), false);
            assert.throws(() => api.single(table, 10, 0));
        }
    }
});

test("a summary replays exactly to callers of its input in either discovery order", async () => {
    const api = await client;
    for (const early of [false, true]) {
        const m = api.matches(), deliveries = [];
        function addCaller(site, input, caller) {
            const entry = api.entry(m, site, input);
            if (!api.call(m, entry, caller)) return;
            for (let i = 0; i < api.answers(m, entry); i++) {
                deliveries.push([caller, api.destination(m, entry, i), api.result(m, entry, i)]);
            }
        }
        function exit(site, input, reason, value) {
            const entry = api.entry(m, site, input);
            if (!api.deliver(m, entry, reason, value)) return;
            for (let i = 0; i < api.callers(m, entry); i++) deliveries.push([api.caller(m, entry, i), reason, value]);
        }
        const calls = () => {
            addCaller(3, 11, 7);
            addCaller(3, 8, 8);
            addCaller(3, 11, 9);
            addCaller(4, 11, 6);
        };
        const exits = () => {
            exit(3, 11, 0, 11);
            exit(3, 11, 1, 8);
            exit(3, 8, 0, 8);
            exit(4, 11, 2, 11);
        };
        if (early) exits();
        calls();
        exits();
        calls();
        assert.deepEqual(deliveries.sort(), [[6, 2, 11], [7, 0, 11], [7, 1, 8], [8, 0, 8], [9, 0, 11], [9, 1, 8]]);
    }
});

test("independent occupancy remains linear at the final join", async () => {
    const api = await client;
    for (const n of [5, 10, 20, 40, 80, 160]) {
        const o = api.observations();
        for (let p = 0; p < n; p++) {
            for (let i = 0; i <= p; i++) {
                api.observe(o, p, 2 * i);
                api.observe(o, p, 2 * i + 1);
            }
            assert.equal(api.singles(o, p), 2 * (p + 1));
            assert.equal(api.pairs(o, p), 0);
        }
    }
});

test("replacement invalidates equivalent projections and leaves disjoint siblings", async () => {
    const api = await client;
    const changed = (write, contents = false) => Array.from({ length: 8 }, (_, i) => i)
        .filter(read => api.affected(write, read, contents));
    assert.deepEqual(changed(0), [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(changed(0, true), [1, 2, 3, 4, 5, 6, 7]);
    for (const same of [1, 2]) {
        assert.deepEqual(changed(same), [1, 2, 6, 7]);
        assert.deepEqual(changed(same, true), [6, 7]);
    }
    assert.deepEqual(changed(3), [3, 4, 5]);
    assert.deepEqual(changed(4), [4, 5]);
    assert.deepEqual(changed(5), [4, 5]);
});

test("a changed loop premise invalidates a kill even for a different key", async () => {
    const api = await client;
    assert.equal(api.seeded(true), true);
    assert.equal(api.seeded(false), false);
});

test("the same holder can have distinct grants for one backing", async () => {
    const api = await client;
    assert.equal(api.grants(false), true);
    assert.equal(api.grants(true), true);
});

test("joins retain the actual occupancy cases and their duties on re-entry", async () => {
    const api = await client;
    for (let a = 0; a < 5; a++) {
        for (let b = 0; b < 5; b++) {
            for (let c = 0; c < 5; c++) {
                const visits = [a, b, c];
                for (let k = 0; k < 5; k++) assert.equal(api.may(a, b, c, k), visits.includes(k));
                assert.equal(api.mustRead(a, b, c), !visits.includes(0) && !visits.includes(4));
            }
        }
    }
});

test("a reachable empty point can have distinct matching caller edges", async () => {
    const api = await client;
    assert.equal(api.pointHistory(), true);
});

test("a missing caller, stale demand or empty proof withholds the result", async () => {
    const api = await client;
    assert.equal(api.evidenced(true, true, true), true);
    for (const controls of [[false, true, true], [true, false, true], [true, true, false]]) {
        assert.throws(() => api.evidenced(...controls), /comparison|predecessor/i);
    }
});

test("a return can be lost on just one continuation and delivered on the other", async () => {
    const api = await client;
    assert.equal(api.returnDispositions(), true);
});

test("a detached part is absent on failure and the outstanding range remains", async () => {
    const api = await client;
    assert.equal(api.partStates(), true);
});

test("a saved producer and its progress follow the holder, independent of its neighbour", async () => {
    const api = await client;
    assert.equal(api.independentProgress(), true);
});

test("a recursive supplier wakes its callers when a cleanup first reaches a catch", async () => {
    const api = await client;
    for (const early of [false, true]) {
        assert.equal(api.effectsThroughCleanup(early, true), true);
        assert.equal(api.effectsThroughCleanup(early, false), true);
    }
});

test("entry, later execution and close are independent", async () => {
    const api = await client;
    for (const execute of [false, true]) {
        for (const close of [false, true]) assert.equal(api.delayedEffects(execute, close), true);
    }
});

test("a first store is unique only in a local with no incoming callable", async () => {
    const api = await client;
    for (const kind of [0, 1, 2]) assert.equal(api.uniqueFunction(kind), kind === 0);
    assert.equal(api.circularFunction(), true);
});

test("an arrival comparison does not grant permission to ignore an owner", async () => {
    assert.equal((await client).arrivalIsSeparate(), true);
});

test("a break bypasses the empty step while a continue enters that exact occurrence", async () => {
    const api = await client;
    assert.equal(api.emptyRoutes(false), true);
    assert.equal(api.emptyRoutes(true), true);
});

test("a local jump restores the waiting return and preserves the outer close", async () => {
    const api = await client;
    assert.equal(api.closeInsideReturn(), true);
    assert.equal(api.closeContexts(), true);
    for (const reason of [0, 1, 2, 3]) assert.equal(api.closingJump(reason), true);
});

test("a sibling assignment keeps the tested arm, a parent or the same field resets it", async () => {
    const api = await client;
    assert.equal(api.testBasis(0), true);
    assert.equal(api.testBasis(1), false);
    assert.equal(api.testBasis(2), true);
});

test("the same local entry has one point and resumes its own caller in either enclosing context", async () => {
    assert.equal((await client).localContinuation(false), true);
});

test("after displacement both caller edges reach the same outward continuation", async () => {
    assert.equal((await client).localContinuation(true), true);
});

test("only a vacant field of a building receiver acquires a new rank", async () => {
    const api = await client;
    for (const first of [0, 1]) {
        assert.equal(api.fieldOrder(first, false), first);
        assert.equal(api.fieldOrder(first, true), 1 - first);
    }
    assert.equal(api.constructionBranches(), true);
});

test("a closed operation can remove ways but cannot add an earlier failing exit or a new completion", async () => {
    const api = await client;
    for (const change of [0, 1, 2, 3, 4]) assert.equal(api.closedWay(change), change < 2);
});

test("a real Protect with a pending return has one loss on replacement and none on ordinary resume", async () => {
    const api = await client;
    assert.equal(api.lostReturns(false), 0);
    assert.equal(api.lostReturns(true), 1);
});

test("a partial owner ends only present fields in reverse arrival and a full receiver ends as one", async () => {
    const api = await client;
    assert.equal(api.receiverEnd(false, false), 21);
    assert.equal(api.receiverEnd(true, false), 12);
    assert.equal(api.receiverEnd(false, true), 9);
});
