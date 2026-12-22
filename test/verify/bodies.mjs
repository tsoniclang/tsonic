// Bodies as plain objects. A slot is { kind, scope }, a block is a list of operations.
// A body without a result gets the return at its end, as lowering writes it, except if it is `open`.
export function build(client, body) {
    const draft = client.createDraft();
    const returns = body.operations.at(-1)?.kind === "return", results = body.slots.some(({ kind }) => kind === "result");
    if (!body.open && !returns && !results) body.operations = [...body.operations, { kind: "return" }];
    for (let i = 1; i < (body.scopes ?? 1); i += 1) client.scope(draft);
    for (let i = 0; i < (body.loops ?? 0); i += 1) client.loop(draft);
    for (const { kind, scope = 0 } of body.slots) {
        if (kind === "input") client.input(draft);
        else if (kind === "result") client.result(draft);
        else if (kind === "local") client.local(draft, scope);
        else client.temporary(draft, scope);
    }
    const block = operations => {
        operations.forEach(write);
        for (const { id } of operations) client.append(draft, id);
        return client.block(draft);
    };
    const inputs = slots => { for (const slot of slots ?? []) client.take(draft, slot); };
    const add = {
        copy: row => client.copy(draft, row.to, row.from),
        write: row => client.write(draft, row.to, row.value),
        set: row => client.setConstant(draft, row.to, 0),
        sum: row => client.sum(draft, row.to, row.left, row.right, row.checked ?? false),
        call: row => { inputs(row.inputs); client.callInstance(draft, row.to ?? null, row.instance); },
        value: row => { inputs(row.inputs); client.callValue(draft, row.to ?? null, row.callee); },
        scope: row => client.inScope(draft, row.mark, block(row.body)),
        choose: row => { const yes = block(row.yes), no = block(row.no); client.choose(draft, row.test, yes, no); },
        fixed: row => { const yes = block(row.yes), no = block(row.no); client.chooseConstant(draft, row.test ? 1 : 0, yes, no); },
        loop: row => { const first = block(row.body), step = block(row.step); client.repeat(draft, row.mark, first, step); },
        return: () => client.leaveReturn(draft),
        break: row => client.leaveBreak(draft, row.mark),
        continue: row => client.leaveContinue(draft, row.mark),
        throw: row => client.leaveThrow(draft, row.error),
    };
    function write(row) {
        add[row.kind](row);
        row.id = client.operations(draft) - 1;
    }
    return client.finish(draft, block(body.operations));
}

export function each(operations, visit) {
    for (const row of operations) {
        visit(row);
        for (const part of ["body", "step", "yes", "no"]) if (row[part]) each(row[part], visit);
    }
}

// The answer by definition: sets are copied at every branch and loops are repeated without any memory.
export function expected(body, instances = []) {
    const finds = new Set(), exits = new Set(), outcomes = new Map();
    const named = slot => ["input", "local"].includes(body.slots[slot].kind);
    const own = body.slots.map(slot => slot.scope ?? 0);
    const meet = states => {
        const live = states.filter(state => state !== null);
        return live.length === 0 ? null : new Set([...live[0]].filter(slot => live.every(state => state.has(slot))));
    };
    const reads = row => ({
        copy: () => [row.from], write: () => [row.value], sum: () => [row.left, row.right], choose: () => [row.test],
        call: () => row.inputs ?? [], value: () => [row.callee, ...row.inputs ?? []], throw: () => [row.error],
    })[row.kind]?.() ?? [];
    const leave = (scope, row, way) => exits.add(scope + " " + row.id + " " + way);
    const without = (state, scope) => new Set([...state].filter(slot => own[slot] !== scope));

    function run(block, state, open) {
        for (const row of block) {
            if (state === null) return null;
            state = one(row, new Set(state), open);
        }
        return state;
    }
    function one(row, state, open) {
        const sound = reads(row).every(slot => state.has(slot));
        if (row.kind === "copy" && !sound && named(row.from)) finds.add(row.id + " " + row.from);
        const settle = (fails, next) => { outcomes.set(row.id, [fails, next !== null]); return next; };
        const scopes = open.filter(item => item.scope !== undefined).reverse();
        if (row.kind === "scope") {
            let after = run(row.body, state, [...open, { scope: row.mark }]);
            if (after !== null) {
                if (row.body.length !== 0) leave(row.mark, row.body.at(-1), "completed");
                after = without(after, row.mark);
            }
            return settle(false, after);
        }
        if (row.kind === "choose") return settle(false, meet([run(row.yes, state, open), run(row.no, state, open)]));
        if (row.kind === "fixed") return settle(false, run(row.test ? row.yes : row.no, state, open));
        if (row.kind === "loop") {
            for (let head = state;;) {
                const item = { loop: row.mark, breaks: [], continues: [] };
                const inside = [...open, item];
                const end = run(row.body, head, inside);
                const back = run(row.step, meet([end, ...item.continues]), inside);
                const next = meet([head, back]);
                if (next.size === head.size) return settle(false, meet(item.breaks));
                head = next;
            }
        }
        if (row.kind === "return" || row.kind === "throw") {
            for (const { scope } of scopes) leave(scope, row, "left");
            return settle(row.kind === "throw", null);
        }
        if (row.kind === "break" || row.kind === "continue") {
            for (let depth = open.length - 1; ; depth -= 1) {
                const item = open[depth];
                if (item.scope !== undefined) {
                    leave(item.scope, row, "left");
                    state = without(state, item.scope);
                } else if (item.loop === row.mark) {
                    item[row.kind + "s"].push(state);
                    return settle(false, null);
                }
            }
        }
        const call = row.kind === "call" ? instances[row.instance] : { fails: row.kind === "value" || row.checked === true, completes: true };
        if (call.fails) for (const { scope } of scopes) leave(scope, row, "failed");
        if (!call.completes) return settle(call.fails, null);
        if (row.kind === "write") {
            if (sound) state.add(row.to);
        } else if (row.to !== undefined && row.to !== null) sound ? state.add(row.to) : state.delete(row.to);
        return settle(call.fails, state);
    }
    const start = new Set(body.slots.flatMap((slot, i) => slot.kind === "input" ? [i] : []));
    run(body.operations, start, [{ scope: 0 }]);
    each(body.operations, row => { if (!outcomes.has(row.id)) outcomes.set(row.id, [false, false]); });
    return { finds: [...finds].sort(), exits: [...exits].sort(), outcomes };
}

// A seed always gives the same body. Slots are used inside their scope only.
export function generate(seed, instances) {
    let state = seed >>> 0;
    const next = () => {
        state = state + 0x6d2b79f5 >>> 0;
        let t = Math.imul(state ^ state >>> 15, state | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return (t ^ t >>> 14) >>> 0;
    };
    const below = count => next() % count, chance = percent => below(100) < percent;
    const slots = [{ kind: "input" }, { kind: "input" }];
    const body = { slots, scopes: 1, loops: 0, operations: [] };
    const add = (kind, scope) => slots.push({ kind, scope }) - 1;
    const pick = list => list[below(list.length)];

    function value(into, view) {
        const to = add("temporary", view.scope);
        if (chance(15)) into.push({ kind: "set", to });
        else if (chance(65)) into.push({ kind: "copy", to, from: pick(view.names) });
        else if (chance(50)) into.push({ kind: "sum", to, left: value(into, view), right: value(into, view), checked: chance(50) });
        else into.push({ kind: "call", to, instance: below(instances), inputs: chance(50) ? [value(into, view)] : [] });
        return to;
    }
    function block(depth, view) {
        const into = [], names = [...view.names], inside = { ...view, names };
        for (let count = 1 + below(4); count > 0; count -= 1) statement(into, depth, inside);
        return into;
    }
    function statement(into, depth, view) {
        const kind = depth === 0 ? below(6) : below(12);
        if (kind < 2) view.names.push(add("local", view.scope));
        else if (kind < 4) into.push({ kind: "write", value: value(into, view), to: pick(view.names) });
        else if (kind === 4) value(into, view);
        else if (kind === 5) {
            if (view.loops.length !== 0 && chance(70)) into.push({ kind: chance(50) ? "break" : "continue", mark: pick(view.loops) });
            else if (chance(30)) into.push({ kind: "throw", error: value(into, view) });
            else if (chance(30)) into.push({ kind: "return" });
        } else if (kind < 8) {
            const mark = body.scopes++;
            into.push({ kind: "scope", mark, body: block(depth - 1, { ...view, scope: mark }) });
        } else if (kind < 10) into.push({ kind: "choose", test: value(into, view), yes: arm(depth, view), no: chance(40) ? [] : arm(depth, view) });
        else if (kind === 10 && chance(50)) into.push({ kind: "fixed", test: chance(50), yes: arm(depth, view), no: arm(depth, view) });
        else {
            const mark = body.loops++, scope = body.scopes++;
            const inside = { ...view, scope, loops: [...view.loops, mark] };
            into.push({ kind: "loop", mark, body: [{ kind: "scope", mark: scope, body: block(depth - 1, inside) }], step: chance(50) ? [] : [{ kind: "set", to: pick(view.names) }] });
        }
    }
    const arm = (depth, view) => {
        const mark = body.scopes++;
        return [{ kind: "scope", mark, body: block(depth - 1, { ...view, scope: mark }) }];
    };
    body.operations = block(4, { scope: 0, names: [0, 1], loops: [] });
    return body;
}
