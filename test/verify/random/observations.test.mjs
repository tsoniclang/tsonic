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
