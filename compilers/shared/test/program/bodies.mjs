import assert from "node:assert/strict";
import { compileClient } from "./build.mjs";

// Exercise the closed forms without compiling a source program into the expected rows.
export async function checkBodyForms() {
    const api = await compileClient("test/program/ownership/ticket.tsonic.ts");
    assert.equal(api.traversalForms(), true);
    assert.equal(api.boundaryForms(), true);
    assert.equal(api.cleanupForms(), true);
    assert.equal(api.tableForms(), true);
    assert.equal(api.constructorReceiver(), true);
    assert.equal(api.emptyEntries(), true);
    assert.equal(api.blockOrder(), true);
    assert.equal(api.ticketTrace(), true);
    const rows = await compileClient("test/program/ownership/forms.tsonic.ts");
    assert.equal(rows.bodyReaders(), true);
    assert.equal(rows.exactUses(), true);
    assert.equal(rows.indexedUses(), true);
    assert.equal(rows.returnUses(), true);
    assert.equal(rows.operationForms(), true);
    assert.equal(rows.pathInputs(), true);
    assert.equal(rows.builtInForms(), true);
    const selection = await compileClient("test/program/ownership/selection.tsonic.ts");
    assert.equal(selection.selectionIssues(), true);
    assert.equal(selection.chosenTicket(), true);
    assert.equal(selection.selectedHook(), true);
    assert.equal(selection.implicitEnds(), true);
    assert.equal(selection.patternSite(), true);
    assert.equal(selection.callDependencies(), true);
    assert.equal(selection.selectedLoans(), true);
    assert.equal(selection.externalEffects(), true);
}

// Random bodies as plain objects. A seed always gives the same body.
function randomBits(seed) {
    let state = seed >>> 0;
    const next = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return (t ^ (t >>> 14)) >>> 0;
    };
    const below = count => next() % count,
        chance = percent => below(100) < percent;
    return { below, chance };
}

function createContext(seed) {
    const { below, chance } = randomBits(seed);
    const slots = [
        { temporary: false },
        { temporary: false },
        { temporary: false, handle: true },
        { temporary: false, loan: true },
        { temporary: false, loan: true },
    ];
    return { slots, below, chance, fresh: kind => slots.push({ temporary: true, ...kind }) - 1 };
}

function last(context, list, percent) {
    return list.length !== 0 && context.chance(percent) ? list[context.below(list.length)] : null;
}

// A place in a temporary: an owned object, a field, a loan, or a loan that a call has given back.
function inside(context, into, depth, known) {
    const { below, chance, fresh } = context;
    const kind = below(5),
        more = chance(30) ? ["field"] : [];
    if (kind < 2) {
        const root = fresh({ handle: kind === 0 });
        into.push({ kind: "call", result: root, inputs: chance(40) ? [value(context, into, depth, known)] : [] });
        return { root, steps: ["field", ...more] };
    }
    if (kind === 2) {
        return { root: below(3), steps: [...more, { index: value(context, into, depth, known) }] };
    }
    const loan = fresh({ loan: true });
    into.push({ kind: "lend", result: loan, place: place(context, into, depth, known), changes: chance(60) });
    if (kind === 3) {
        return { root: loan, steps: ["target", ...more] };
    }
    const root = fresh({ loan: true });
    into.push({
        kind: "call",
        result: root,
        inputs: [loan, ...(chance(30) ? [value(context, into, depth, known)] : [])],
        gives: true,
    });
    if (chance(10)) {
        known.push(root);
    }
    return { root, steps: ["target", ...more] };
}

function place(context, into, depth, known) {
    const { below, chance } = context;
    if (depth > 0 && chance(20)) {
        return inside(context, into, depth - 1, known);
    }
    const root = below(5),
        steps = context.slots[root].loan ? ["target"] : [];
    if (chance(30)) {
        steps.push("field");
    }
    if (chance(20)) {
        steps.push({ index: below(3) });
    }
    return { root, steps };
}

// Adds the operations of an expression. The result is the temporary that holds its value.
function value(context, into, depth, known) {
    const { below, chance, fresh } = context;
    const old = last(context, known, 6);
    if (old !== null) {
        return old;
    }
    const result = fresh();
    const kind = depth === 0 ? below(3) : below(11);
    if (kind === 0) {
        into.push({ kind: "copy", result, place: place(context, into, depth, known) });
    } else if (kind === 1) {
        into.push({ kind: "call", result, inputs: [] });
    } else if (kind === 2) {
        const lent =
            depth > 0 && chance(30)
                ? { root: value(context, into, depth - 1, known), steps: [] }
                : place(context, into, depth, known);
        into.push({ kind: "lend", result, place: lent, changes: chance(60) });
    } else if (kind === 3 || kind === 4) {
        const operand = () =>
            chance(40)
                ? place(context, into, depth, known)
                : { root: value(context, into, depth - 1, known), steps: [] };
        const left = operand(),
            right = operand();
        into.push({ kind: "compare", result, left, right });
    } else if (kind === 5) {
        const test = place(context, into, depth, known),
            yes = [],
            no = [];
        for (const arm of [yes, no]) {
            if (chance(10)) {
                statement(context, arm, 0, known);
            }
            const computed = value(context, arm, depth - 1, known);
            arm.push({ kind: "write", place: { root: result, steps: [] }, value: computed });
            if (chance(20)) {
                arm.push({ kind: "scope", body: arm.splice(below(arm.length + 1)) });
            }
            if (arm.at(-1).body?.length === 0) {
                arm.pop();
            }
        }
        into.push({ kind: "choose", test, yes, no, fills: result });
    } else if (kind === 9) {
        const body = [];
        if (chance(20)) {
            statement(context, body, 0, known);
        }
        const computed = value(context, body, depth - 1, [...known]);
        body.push({ kind: "write", place: { root: result, steps: [] }, value: computed });
        into.push(chance(80) ? { kind: "scope", body } : { kind: "choose", test: place(context), yes: body, no: [] });
    } else if (kind === 10) {
        const held = fresh();
        into.push({ kind: "pin", held, place: place(context) });
        const computed = value(context, into, depth - 1, known);
        into.push({ kind: "unpin", held }, { kind: "write", place: { root: result, steps: [] }, value: computed });
    } else if (kind === 6) {
        into.push({ kind: "wait", result, task: value(context, into, depth - 1, known) });
    } else {
        const inputs = Array.from({ length: below(4) }, () => value(context, into, depth - 1, known));
        if (chance(8)) {
            inputs.reverse();
        }
        into.push({ kind: "call", result, inputs });
    }
    if (chance(5)) {
        into.push({ kind: "bound", index: place(context), length: place(context) });
    }
    if (chance(8)) {
        known.push(result);
    }
    return result;
}

function statement(context, into, depth, known) {
    const { below, chance } = context;
    const kind = depth === 0 ? 0 : below(5);
    if (kind === 3) {
        into.push({ kind: "scope", body: block(context, depth - 1, [...known]) });
    } else if (kind === 4) {
        into.push({
            kind: "choose",
            test: place(context),
            yes: block(context, depth - 1, [...known]),
            no: block(context, depth - 1, [...known]),
        });
    } else {
        const source = value(context, into, 3, known),
            target = place(context);
        into.push({
            kind: "write",
            place: target.steps.length === 1 && target.steps[0] === "target" ? { root: below(3), steps: [] } : target,
            value: source,
            hook: chance(15),
        });
    }
}

function block(context, depth, known) {
    const operations = [];
    for (let count = 1 + context.below(4); count > 0; count -= 1) {
        statement(context, operations, depth, known);
    }
    return operations;
}

export function generate(seed) {
    const context = createContext(seed);
    return { slots: context.slots, operations: block(context, 2, []) };
}
