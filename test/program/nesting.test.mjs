import assert from "node:assert/strict";
import { before, test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { compileClient } from "./build.mjs";
import { generate } from "./bodies.mjs";

let client;
before(async () => { client = await compileClient("test/program/client.tsonic.ts"); });

// A place is { root, steps }. A step is "field", "target", "payload" or { index: slot }.
const at = (root, ...steps) => ({ root, steps });

function analyse(body, late = false) {
    const writer = client.createWriter();
    for (const slot of body.slots) slot.handle ? client.handleSlot(writer, slot.temporary) : client.slot(writer, slot.temporary, slot.loan ?? false);
    const place = ({ root, steps }) => {
        for (const step of steps) typeof step === "string" ? client[step](writer) : client.element(writer, step.index);
        return client.place(writer, root);
    };
    const block = operations => {
        const rows = operations.map(operation);
        for (const row of rows) client.append(writer, row);
        return client.block(writer);
    };
    const operation = row => {
        switch (row.kind) {
            case "copy": return client.copy(writer, row.result, place(row.place));
            case "lend": return client.lend(writer, row.result, place(row.place), row.changes);
            case "write": return client.write(writer, place(row.place), row.value, row.hook ?? false);
            case "compare": return client.compare(writer, row.result, place(row.left), place(row.right));
            case "bound": return client.bound(writer, place(row.index), place(row.length));
            case "wait": return client.wait(writer, row.result, row.task);
            case "advance": return client.advance(writer, row.result, row.sequence);
            case "scope": return client.scope(writer, block(row.body), row.plain ?? null);
            case "pin": return client.pin(writer, row.held, place(row.place));
            case "unpin": return client.unpin(writer, row.held);
            case "choose": {
                const yes = block(row.yes), no = block(row.no);
                return client.choose(writer, place(row.test), yes, no);
            }
            case "call":
                for (const input of row.inputs) client.take(writer, input);
                return client.call(writer, row.result);
        }
    };
    const root = block(body.operations);
    for (const { slot, path, plain } of body.releases ?? []) client.release(writer, place(path ?? at(slot)), plain);
    const nesting = late ? client.analyseLate(writer, root) : client.analyse(writer, root);
    return new Set(body.slots.flatMap((slot, i) => client.nests(nesting, i) ? [i] : []));
}

// Runs a body. With `nested`, an operation that fills a nested temporary runs when its result is needed,
// and every operation reads its inputs from left to right. With `late` it finds each place then, and reads the value only when
// it runs. A call reads the values even after its effects.
function run(body, nested, late = false) {
    const trace = [], values = body.slots.map((slot, i) => slot.temporary ? undefined : slot.loan ? { loan: i, path: [] } : i + 1);
    const contents = new Map(body.slots.map((slot, i) => [i, 100 + i]));
    const writers = new Map(), changing = [];
    let count = 0;
    const mix = (...parts) => parts.reduce((sum, part) => Math.imul(sum ^ part, 0x01000193) >>> 0, 0x811c9dc5);
    const whole = row => row.kind === "write" && row.place.steps.length === 0 && body.slots[row.place.root].temporary;
    // The place of each operation in the order of core, and the last use of each temporary.
    const order = new Map(), last = new Map();
    const placed = row => [row.place, row.left, row.right, row.index, row.length, row.test].filter(place => place?.steps !== undefined);
    const visit = operations => operations.forEach(row => {
        order.set(row, order.size);
        for (const { root, steps } of placed(row)) for (const id of [root, ...steps.map(step => step.index)]) last.set(id, order.size);
        for (const id of [...row.inputs ?? [], row.value, row.task]) last.set(id, order.size);
        if (whole(row)) writers.set(row.place.root, row);
        if (row.kind === "lend" && row.changes) changing.push(row.place);
        if (row.kind === "choose") { visit(row.yes); visit(row.no); }
        if (row.kind === "scope") visit(row.body);
        const result = row.result ?? (row.kind === "choose" ? row.fills : undefined);
        if (result !== undefined) writers.set(result, row);
    });
    visit(body.operations);
    // The local that a loan goes to, or null if it goes to what a temporary owns. Nobody else reaches that. With `change` also
    // null if a loan on the way is only for reading.
    const origin = ({ root, steps }, change) => {
        if (!body.slots[root].temporary) return root;
        const row = writers.get(root);
        if (steps[0] !== "target" || change && row.changes === false) return null;
        return origin(row.kind === "lend" ? row.place : at(row.inputs[0], "target"), change);
    };
    const lent = new Set(changing.map(place => origin(place, true)).filter(root => root !== null));
    // Nothing changes a local while a temporary has a loan of it that is still used. The language refuses such a body.
    const loans = body.slots.flatMap((slot, id) => slot.temporary && slot.loan && writers.has(id)
        ? [{ local: origin(at(id, "target"), false), from: order.get(writers.get(id)), to: (last.get(id) ?? 0) - 1 }] : []);
    const held = (row, id) => loans.some(loan => loan.local === id && loan.from < order.get(row) && order.get(row) < loan.to);

    const ending = operations => operations.at(-1).kind === "scope" ? ending(operations.at(-1).body) : operations.at(-1);
    // A target that reads late reads a local when it needs the value.
    const live = id => ({ read: () => values[id], found: () => live(id) });
    const slot = id => {
        if (!nested.has(id)) return late && !body.slots[id].temporary ? live(id) : values[id];
        const row = writers.get(id);
        if (row.kind !== "choose") return perform(row);
        const operations = force(load(row.test)) % 2 === 0 ? row.yes : row.no;
        execute(operations);
        return slot(ending(operations).value);
    };
    const codes = { field: 7, target: 8, payload: 9 };
    const address = ({ root, steps }) => [steps[0] === "target" && !body.slots[root].temporary ? { loan: root, path: [] } : slot(root),
        ...steps.map(step => step.index === undefined ? codes[step] : slot(step.index))];
    // A loan is a slot and the way from there. The loan of a temporary has the value with it.
    const force = value => {
        if (value === null || typeof value !== "object") return value;
        if (value.reborrow) return force(value.reborrow());
        return value.read ? force(value.read()) : { loan: value.loan, path: value.path.map(force), held: force(value.held) };
    };
    // An operation gets a place by its address, so the way to the place is known before the operation does anything.
    const later = (place, parts) => ({
        read: () => value(place, parts.map(force)), found: () => later(place, [ready(parts[0]), ...parts.slice(1).map(force)]),
    });
    const ready = value => {
        if (value === null || typeof value !== "object") return value;
        return value.reborrow ? ready(value.reborrow()) : value.found ? value.found()
            : { ...value, path: value.path.map(force), held: ready(value.held) };
    };
    const number = value => typeof value === "object" ? mix(1000 + value.loan, ...value.path.map(number)) : value;
    const referent = ({ loan: id, path, held }) => {
        const whole = body.slots[id].loan ? contents.get(id) : body.slots[id].temporary ? number(held) : values[id];
        return path.length === 0 ? whole : mix(whole, ...path.map(number));
    };
    const load = place => {
        const parts = address(place);
        return late ? later(place, parts) : value(place, parts);
    };
    const value = (place, parts) => {
        // Only the root is followed. While any other value holds a loan, nobody else can change what it refers to.
        if (place.steps[0] === "target") return mix(referent(parts[0]), ...parts.slice(1).map(number));
        return place.steps.length === 0 && typeof parts[0] !== "object" ? parts[0] : mix(...parts.map(number));
    };
    // `finish` gives the event. It is asked after the effects if the target reads late.
    const outside = (row, finish) => {
        const early = late ? null : finish();
        count += 1;
        for (const id of lent) if (!held(row, id)) body.slots[id].loan ? contents.set(id, mix(contents.get(id), count)) : values[id] = mix(values[id], count);
        trace.push(early ?? finish());
        return mix(count, 3);
    };
    const show = value => typeof value === "object" ? "loan " + [value.loan, ...value.path.map(show)].join(".")
        + (value.held === undefined ? "" : " of " + show(value.held)) : value;
    const reborrowed = (loan, path) => ({ ...loan, path: [...loan.path, ...path.slice(1)] });
    function perform(row) {
        switch (row.kind) {
            case "write": return slot(row.value);
            case "copy": return load(row.place);
            case "lend": {
                const [first, ...path] = address(row.place), { root, steps } = row.place;
                if (steps[0] !== "target") return { loan: root, path, held: body.slots[root].temporary ? first : undefined };
                return late ? { reborrow: () => reborrowed(force(first), path) } : reborrowed(first, path);
            }
            case "compare": {
                const left = load(row.left), right = load(row.right);
                return mix(force(left), force(right));
            }
            case "call": {
                const inputs = row.inputs.map(slot).map(ready);
                let first;
                const result = outside(row, () => {
                    const values = inputs.map(force);
                    first = values[0];
                    return "call " + values.map(show).join(" ");
                });
                return row.gives ? first : result;
            }
            case "wait": {
                const task = ready(slot(row.task));
                return outside(row, () => "wait " + show(force(task)));
            }
        }
    }
    function execute(operations) {
        for (const row of operations) {
            if (row.kind === "pin" || row.kind === "unpin") continue;
            if (whole(row) && nested.has(row.place.root)) continue;
            if (row.kind === "write") {
                const simple = row.place.steps.length === 0;
                const where = simple ? null : address(row.place);
                const written = ready(slot(row.value));
                if (late && !simple) where.splice(0, where.length, ready(where[0]), ...where.slice(1).map(force));
                if (row.hook && late) outside(row, () => "hook");
                const value = force(written);
                const root = !simple && row.place.steps[0] === "target" ? force(where[0]).loan : row.place.root;
                if (!simple) trace.push("store " + where.map(force).map(show).join(".") + " " + show(value));
                if (!held(row, root)) {
                    if (simple) values[root] = value;
                    else if (body.slots[root].loan) contents.set(root, mix(contents.get(root), 5));
                    else if (typeof values[root] === "number") values[root] = mix(values[root], 5);
                }
                if (row.hook && !late) outside(row, () => "hook");
            } else if (row.kind === "bound") trace.push("bound " + force(load(row.index)) + " " + force(load(row.length)));
            else if (row.kind === "scope") execute(row.body);
            else if (row.kind === "choose") {
                if (row.fills === undefined || !nested.has(row.fills)) execute(force(load(row.test)) % 2 === 0 ? row.yes : row.no);
            } else if (!nested.has(row.result)) values[row.result] = force(perform(row));
        }
    }
    execute(body.operations);
    return { trace, values: values.filter((_, i) => !body.slots[i].temporary).map(show), contents: [...contents.values()] };
}

const local = { temporary: false }, loan = { temporary: false, loan: true }, temporary = { temporary: true };
const copy = (result, place) => ({ kind: "copy", result, place });
const lend = (result, place) => ({ kind: "lend", result, place, changes: true });
const call = (result, ...inputs) => ({ kind: "call", result, inputs });
const write = (place, value, hook) => ({ kind: "write", place, value, hook });
const compare = (result, left, right) => ({ kind: "compare", result, left, right });

const scope = (body, plain) => ({ kind: "scope", body, plain });

const cases = [
    ["inputs in order", [local, temporary, temporary, temporary],
        [call(1), call(2), call(3, 1, 2), write(at(0), 3)], [1, 2, 3]],
    ["inputs out of order", [local, temporary, temporary, temporary],
        [call(1), call(2), call(3, 2, 1), write(at(0), 3)], [3]],
    ["read twice", [local, temporary, temporary], [call(1), call(2, 1, 1), write(at(0), 2)], [2]],
    ["an operation without a result between", [local, temporary, temporary],
        [call(1), { kind: "bound", index: at(0), length: at(0) }, call(2, 1), write(at(0), 2)], [2]],
    ["a call that changes an earlier operand", [local, temporary, temporary, temporary],
        [lend(1, at(0)), call(2, 1), compare(3, at(0), at(2)), write(at(0), 3)], [1, 3]],
    ["a call that changes a later operand", [local, temporary, temporary, temporary],
        [lend(1, at(0)), call(2, 1), compare(3, at(2), at(0)), write(at(0), 3)], [1, 2, 3]],
    ["a field written through a loan", [loan, temporary, temporary],
        [lend(1, at(0, "target")), call(2, 1), write(at(0, "target", "field"), 2)], [1, 2]],
    ["a field of a value that a call can replace", [local, temporary, temporary],
        [lend(1, at(0)), call(2, 1), write(at(0, "field"), 2)], [1]],
    ["an index that a call changes", [loan, local, temporary, temporary],
        [lend(2, at(1)), call(3, 2), write(at(0, "target", { index: 1 }), 3)], [2]],
    ["a choice between expressions", [local, temporary, temporary, temporary, temporary],
        [call(1), { kind: "choose", test: at(0), yes: [call(2), write(at(3), 2)], no: [copy(4, at(0)), write(at(3), 4)], fills: 3 },
            write(at(0), 3)], [2, 3, 4]],
    ["a choice as the last input", [local, temporary, temporary, temporary, temporary, temporary],
        [call(1), { kind: "choose", test: at(0), yes: [call(2), write(at(3), 2)], no: [copy(4, at(0)), write(at(3), 4)], fills: 3 },
            call(5, 1, 3), write(at(0), 5)], [1, 2, 3, 4, 5]],
    ["a choice with a statement", [local, temporary, temporary, temporary],
        [{ kind: "choose", test: at(0), yes: [{ kind: "bound", index: at(0), length: at(0) }, call(1), write(at(2), 1)],
            no: [call(3), write(at(2), 3)], fills: 2 }, write(at(0), 2)], [1, 3]],
    ["a use in an inner block", [local, temporary],
        [call(1), { kind: "scope", body: [write(at(0), 1)] }], []],
    ["a use after an inner block", [local, temporary, temporary],
        [scope([call(1)]), call(2, 1), write(at(0), 2)], [1, 2]],
    ["a temporary that a write fills", [local, temporary, temporary],
        [call(1), write(at(2), 1), write(at(0), 2)], [1, 2]],
    ["a test in a scope of its own", [local, temporary, temporary],
        [scope([compare(1, at(0), at(0)), write(at(2), 1)]), { kind: "choose", test: at(2), yes: [], no: [] }], [1, 2]],
    ["a scope as the last input", [local, temporary, temporary, temporary, temporary],
        [call(1), scope([call(2), write(at(3), 2)]), call(4, 1, 3), write(at(0), 4)], [1, 2, 3, 4]],
    ["a scope that begins with a statement, as the last input", [local, temporary, temporary, temporary, temporary],
        [call(1), scope([{ kind: "bound", index: at(0), length: at(0) }, call(2), write(at(3), 2)]), call(4, 1, 3), write(at(0), 4)], [2, 3, 4]],
    ["a scope with a release", [local, temporary, temporary],
        [scope([call(1), write(at(2), 1)], false), write(at(0), 2)], [1]],
    ["a scope with a plain release", [local, temporary, temporary],
        [scope([call(1), write(at(2), 1)], true), write(at(0), 2)], [1, 2]],
    ["a scope that an operation follows", [local, temporary, temporary],
        [scope([call(1), write(at(2), 1), { kind: "bound", index: at(0), length: at(0) }]), write(at(0), 2)], [1]],
    ["a choice between scopes", [local, temporary, temporary, temporary],
        [{ kind: "choose", test: at(0), yes: [scope([call(1), write(at(3), 1)])], no: [scope([call(2), write(at(3), 2)])], fills: 3 },
            write(at(0), 3)], [1, 2, 3]],
    ["a choice with a statement before a scope", [local, temporary, temporary, temporary],
        [{ kind: "choose", test: at(0), yes: [{ kind: "bound", index: at(0), length: at(0) }, scope([call(1), write(at(3), 1)])],
            no: [call(2), write(at(3), 2)], fills: 3 }, write(at(0), 3)], [1, 2]],
    ["a held place", [local, temporary, temporary, temporary],
        [{ kind: "pin", held: 1, place: at(0) }, call(2), { kind: "unpin", held: 1 }, call(3, 2), write(at(0, "field"), 3)], [2, 3]],
    ["the step of a sequence, which other code can see", [local, local, temporary, temporary, temporary, temporary],
        [lend(2, at(0)), copy(3, at(0)), { kind: "advance", result: 4, sequence: 1 }, call(5, 2, 3, 4), write(at(0), 5)], [5]],
];

test("temporaries that can be written at their use", () => {
    for (const [name, slots, operations, expected] of cases) {
        assert.deepEqual([...analyse({ slots, operations })], expected, name);
    }
});

test("an owner that has to be released keeps its name", () => {
    const body = { slots: [local, temporary, temporary, temporary], operations: [call(1), call(2), call(3, 1, 2), write(at(0), 3)] };
    assert.deepEqual([...analyse({ ...body, releases: [{ slot: 1, plain: false }] })], [2, 3]);
    assert.deepEqual([...analyse({ ...body, releases: [{ slot: 1, plain: true }] })], [1, 2, 3]);
    assert.deepEqual([...analyse({ ...body, releases: [{ slot: 2, plain: false }] })], [3]);
});

test("a release keeps the index of an element after its ordinary use", () => {
    const slots = [local, temporary, temporary];
    const operations = [call(1), call(2, 1), write(at(0), 2)];
    const path = at(0, "field", { index: 1 });
    const nested = plain => [...analyse({ slots, operations, releases: [{ path, plain }] })];
    assert.deepEqual(nested(false), [2]);
    assert.deepEqual(nested(true), [1, 2]);
});

test("a hook that runs before an assignment counts as a call", () => {
    const slots = [local, temporary, local, temporary, temporary, temporary, temporary, temporary];
    const body = hook => ({ slots, operations: [lend(1, at(0)), write(at(2), 1),
        { kind: "choose", test: at(2), fills: 3, yes: [copy(4, at(2)), write(at(3), 4, hook)], no: [copy(5, at(2)), write(at(3), 5)] },
        compare(6, at(0), at(3)), write(at(0), 6)] });
    assert.equal(analyse(body(false)).has(3), true);
    assert.equal(analyse(body(true)).has(3), false);
});

test("nested operations have the same effects in the same order", () => {
    let temporaries = 0, nestedCount = 0;
    for (let seed = 1; seed <= 20000; seed += 1) {
        const body = generate(seed);
        const nested = analyse(body);
        const expected = run(body, new Set());
        assert.deepEqual(run(body, nested), expected, "seed " + seed);
        temporaries += body.slots.filter(slot => slot.temporary).length;
        nestedCount += nested.size;
    }
    assert.ok(nestedCount * 4 > temporaries, nestedCount + " of " + temporaries + " are nested");
});

// A hook runs before the store there, so a value that is still read from the old place would be wrong.
test("the same holds for a target that reads a place only when the operation runs", () => {
    let nestedCount = 0, less = 0, wrong = 0;
    for (let seed = 1; seed <= 20000; seed += 1) {
        const body = generate(seed), nested = analyse(body, true), early = analyse(body);
        assert.deepEqual(run(body, nested, true), run(body, new Set(), true), "seed " + seed);
        assert.deepEqual(run(body, nested), run(body, new Set()), "left to right, seed " + seed);
        if (!isDeepStrictEqual(run(body, early, true), run(body, new Set(), true))) wrong += 1;
        nestedCount += nested.size;
        less += early.size - nested.size;
    }
    assert.ok(less > 0 && nestedCount > less, nestedCount + " are nested, and " + less + " less");
    assert.ok(wrong > 1000, "the first function would be wrong here for " + wrong + " bodies");
});

const handle = { temporary: false, handle: true }, made = { temporary: true, handle: true }, borrowed = { temporary: true, loan: true };

test("an expression is not nested if what it names can change before its use", () => {
    const other = { temporary: false };
    for (const [name, slots, operations, expected] of [
        ["a read before a call that changes it", [other, temporary, temporary, temporary, temporary],
            [copy(1, at(0)), lend(2, at(0)), call(3, 2), compare(4, at(1), at(3)), write(at(0), 4)], [2, 3, 4]],
        ["the same with a place that nobody changes", [other, temporary, temporary, temporary, other],
            [copy(1, at(0)), call(2), compare(3, at(1), at(2)), write(at(4), 3)], [1, 2, 3]],
        ["a field of an object that only its owner can change", [handle, temporary, temporary, temporary, other],
            [copy(1, at(0, "field")), call(2), compare(3, at(1), at(2)), write(at(4), 3)], [1, 2, 3]],
        ["the same with a loan of the object for the call", [handle, temporary, borrowed, temporary, temporary, other],
            [copy(1, at(0, "field")), lend(2, at(0)), call(3, 2), compare(4, at(1), at(3)), write(at(5), 4)], [2, 3, 4]],
        ["a field of an object in a temporary", [other, made, temporary, temporary, temporary],
            [call(1), copy(2, at(1, "field")), call(3), compare(4, at(2), at(3)), write(at(0), 4)], [1, 2, 3, 4]],
        ["the value of a Shared in a temporary", [other, temporary, temporary, temporary, temporary],
            [call(1), copy(2, at(1, "payload", "field")), call(3), compare(4, at(2), at(3)), write(at(0), 4)], [1, 2, 3, 4]],
        ["a loan of an object in a temporary, given back by a call", [other, made, borrowed, borrowed, temporary, temporary, temporary],
            [call(1), lend(2, at(1)), call(3, 2), copy(4, at(3, "target")), call(5), compare(6, at(4), at(5)), write(at(0), 6)], [1, 2, 3, 4, 5, 6]],
        ["a loan of a copy, while the call changes the original", [other, temporary, borrowed, borrowed, temporary, other],
            [copy(1, at(0, "field")), lend(2, at(1)), lend(3, at(0)), call(4, 2, 3), write(at(5), 4)], [1, 3, 4]],
        ["the same without a change", [other, temporary, borrowed, temporary, other],
            [copy(1, at(0, "field")), lend(2, at(1)), call(3, 2), write(at(4), 3)], [1, 2, 3]],
        ["a loan in a field, which others can change afterwards", [other, temporary, temporary, temporary, temporary],
            [copy(1, at(0, "field", "target")), call(2), compare(3, at(1), at(2)), write(at(0), 3)], [2, 3]],
        ["a value through the result of a call", [other, borrowed, borrowed, temporary, borrowed, temporary, temporary, other],
            [lend(1, at(0)), call(2, 1), copy(3, at(2, "target")), lend(4, at(0)), call(5, 4), compare(6, at(3), at(5)), write(at(7), 6)], [1, 2, 4, 5, 6]],
        ["the same without the second call", [other, borrowed, borrowed, temporary, temporary, other],
            [lend(1, at(0)), call(2, 1), copy(3, at(2, "target")), compare(4, at(3), at(0)), write(at(5), 4)], [1, 2, 3, 4]],
        ["a value that the call can change through its other input", [other, temporary, borrowed, temporary, other],
            [copy(1, at(0)), lend(2, at(0)), call(3, 1, 2), write(at(4), 3)], [2, 3]],
        ["a value inside of what is replaced", [other, temporary], [copy(1, at(0, "field")), write(at(0), 1, true)], []],
        ["a value that is only stored", [other, temporary], [copy(1, at(0, "field")), write(at(0), 1)], [1]],
        ["an index that a later input changes", [loan, other, temporary, borrowed, temporary, temporary, other],
            [copy(2, at(0, "target", { index: 1 })), lend(3, at(1)), call(4, 3), compare(5, at(2), at(4)), write(at(6), 5)], [3, 4, 5]],
        ["the same in an array that nobody changes", [other, other, temporary, borrowed, temporary, temporary, other],
            [copy(2, at(0, { index: 1 })), lend(3, at(1)), call(4, 3), compare(5, at(2), at(4)), write(at(6), 5)], [3, 4, 5]],
    ]) assert.deepEqual([...analyse({ slots, operations }, true)], expected, name);
});

test("the time grows with the length of the body", () => {
    const time = length => {
        const slots = [local, ...Array.from({ length: length + 1 }, () => temporary)];
        const operations = Array.from({ length }, (_, i) => call(i + 1));
        operations.push(call(length + 1, ...Array.from({ length }, (_, i) => i + 1)), write(at(0), length + 1));
        const start = performance.now();
        assert.equal(analyse({ slots, operations }).size, length + 1);
        return performance.now() - start;
    };
    time(20000);
    const short = time(20000), long = time(80000);
    assert.ok(long < short * 16 + 50, short + " ms, then " + long + " ms");
});

test("deep choices preserve a nested inner value without recursing on the host", () => {
    const writer = client.createWriter();
    const local = client.slot(writer, false, false);
    const temp = client.slot(writer, true, false);
    const source = client.place(writer, local);
    const empty = client.block(writer);
    client.append(writer, client.copy(writer, temp, source));
    client.take(writer, temp);
    client.append(writer, client.call(writer, client.slot(writer, true, false)));
    let block = client.block(writer);
    for (let depth = 0; depth < 20_000; depth++) {
        client.append(writer, client.choose(writer, source, empty, block));
        block = client.block(writer);
    }
    assert.equal(client.nests(client.analyse(writer, block), temp), true);
});
