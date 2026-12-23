// Random bodies as plain objects. A seed always gives the same body.
export function generate(seed) {
    let state = seed >>> 0;
    const next = () => {
        state = state + 0x6d2b79f5 >>> 0;
        let t = Math.imul(state ^ state >>> 15, state | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return (t ^ t >>> 14) >>> 0;
    };
    const below = count => next() % count, chance = percent => below(100) < percent;
    const slots = [{ temporary: false }, { temporary: false }, { temporary: false, handle: true }, { temporary: false, loan: true },
        { temporary: false, loan: true }];
    const fresh = kind => slots.push({ temporary: true, ...kind }) - 1;
    // A place in a temporary: an owned object, the value of a `Shared`, a loan, or a loan that a call has given back.
    const inside = (into, depth, known) => {
        const kind = below(5), more = chance(30) ? ["field"] : [];
        if (kind < 2) {
            const root = fresh({ handle: kind === 0 });
            into.push({ kind: "call", result: root, inputs: chance(40) ? [value(into, depth, known)] : [] });
            return { root, steps: [kind === 0 ? "field" : "payload", ...more] };
        }
        if (kind === 2) return { root: below(3), steps: [...more, { index: value(into, depth, known) }] };
        const loan = fresh({ loan: true });
        into.push({ kind: "lend", result: loan, place: place(into, depth, known), changes: chance(60) });
        if (kind === 3) return { root: loan, steps: ["target", ...more] };
        const root = fresh({ loan: true });
        into.push({ kind: "call", result: root, inputs: [loan, ...chance(30) ? [value(into, depth, known)] : []], gives: true });
        if (chance(10)) known.push(root);
        return { root, steps: ["target", ...more] };
    };
    const place = (into, depth, known) => {
        if (depth > 0 && chance(20)) return inside(into, depth - 1, known);
        const root = below(5), steps = slots[root].loan ? ["target"] : [];
        if (chance(30)) steps.push("field");
        if (chance(20)) steps.push({ index: below(3) });
        return { root, steps };
    };
    const last = (list, percent) => list.length !== 0 && chance(percent) ? list[below(list.length)] : null;

    // Adds the operations of an expression. The result is the temporary that holds its value.
    function value(into, depth, known) {
        const old = last(known, 6);
        if (old !== null) return old;
        const result = fresh();
        const kind = depth === 0 ? below(3) : below(11);
        if (kind === 0) into.push({ kind: "copy", result, place: place(into, depth, known) });
        else if (kind === 1) into.push({ kind: "call", result, inputs: [] });
        else if (kind === 2) {
            const lent = depth > 0 && chance(30) ? { root: value(into, depth - 1, known), steps: [] } : place(into, depth, known);
            into.push({ kind: "lend", result, place: lent, changes: chance(60) });
        }
        else if (kind === 3 || kind === 4) {
            const operand = () => chance(40) ? place(into, depth, known) : { root: value(into, depth - 1, known), steps: [] };
            const left = operand(), right = operand();
            into.push({ kind: "compare", result, left, right });
        } else if (kind === 5) {
            const test = place(into, depth, known), yes = [], no = [];
            for (const arm of [yes, no]) {
                if (chance(10)) statement(arm, 0, known);
                const computed = value(arm, depth - 1, known);
                arm.push({ kind: "write", place: { root: result, steps: [] }, value: computed });
                if (chance(20)) arm.push({ kind: "scope", body: arm.splice(below(arm.length + 1)) });
                if (arm.at(-1).body?.length === 0) arm.pop();
            }
            into.push({ kind: "choose", test, yes, no, fills: result });
        } else if (kind === 9) {
            const body = [];
            if (chance(20)) statement(body, 0, known);
            const computed = value(body, depth - 1, [...known]);
            body.push({ kind: "write", place: { root: result, steps: [] }, value: computed });
            into.push(chance(80) ? { kind: "scope", body } : { kind: "choose", test: place(), yes: body, no: [] });
        } else if (kind === 10) {
            const held = fresh();
            into.push({ kind: "pin", held, place: place() });
            const computed = value(into, depth - 1, known);
            into.push({ kind: "unpin", held }, { kind: "write", place: { root: result, steps: [] }, value: computed });
        } else if (kind === 6) into.push({ kind: "wait", result, task: value(into, depth - 1, known) });
        else {
            const inputs = Array.from({ length: below(4) }, () => value(into, depth - 1, known));
            if (chance(8)) inputs.reverse();
            into.push({ kind: "call", result, inputs });
        }
        if (chance(5)) into.push({ kind: "bound", index: place(), length: place() });
        if (chance(8)) known.push(result);
        return result;
    }

    function statement(into, depth, known) {
        const kind = depth === 0 ? 0 : below(5);
        if (kind === 3) into.push({ kind: "scope", body: block(depth - 1, [...known]) });
        else if (kind === 4) into.push({ kind: "choose", test: place(), yes: block(depth - 1, [...known]), no: block(depth - 1, [...known]) });
        else {
            const source = value(into, 3, known), target = place();
            into.push({ kind: "write", place: target.steps.length === 1 && target.steps[0] === "target" ? { root: below(3), steps: [] } : target,
                value: source, hook: chance(15) });
        }
    }

    function block(depth, known) {
        const operations = [];
        for (let count = 1 + below(4); count > 0; count -= 1) statement(operations, depth, known);
        return operations;
    }

    return { slots, operations: block(2, []) };
}
