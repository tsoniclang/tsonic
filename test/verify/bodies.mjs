import { compileClient } from "../../bootstrap/client.mjs";

// The client of these tests: it checks a body, with what the test says about its types and the operations that it writes.
export const compileChecker = () => compileClient("test/verify/client.tsonic.ts",
    { roots: ["test/verify/model.tsonic.ts", "test/verify/draft.tsonic.ts"] });

// The types of all test bodies. A type is what its owner has to do, and the types of its fields. The last one is that of errors.
export const types = [
    ["nothing"], ["release"], ["plain", 0], ["release", 1, 0], ["release", 1, 1, 1], ["release", 1], ["release", 5, 1],
    ["finish"], ["finish", 7, 1], ["plain", 2, 2], ["release", 1, 1, 1, 1], ["nothing"],
].map(([duty, ...fields]) => ({ duty, fields }));

export const failure = types.length - 1;

export function describe(client) {
    const result = client.createTypes();
    for (const { duty, fields } of types) {
        client.addType(result, duty, false, "");
        for (const field of fields) client.addField(result, field, "owned");
    }
    return result;
}

const parts = ["body", "handler", "finalizer", "step", "yes", "no", "end"];
const list = place => typeof place === "number" ? [place] : place;

// The slot that a return names. Without one of its own that is the first result slot, or null.
export function returned(body, row) {
    const first = body.slots.findIndex(({ kind }) => kind === "result");
    return row.value ?? (first < 0 ? null : first);
}

// Bodies as plain objects. A slot is { kind, type, scope }, a place is a slot or [slot, ...fields], and a block is a list of
// operations. A body without a result gets the return at its end, as lowering writes it, except if it is `open`.
export function build(client, known, body) {
    const draft = client.createDraft();
    const returns = body.operations.at(-1)?.kind === "return", results = body.slots.some(({ kind }) => kind === "result");
    if (!body.open && !returns && !results) body.operations = [...body.operations, { kind: "return" }];
    for (let i = 1; i < (body.scopes ?? 1); i += 1) client.scope(draft);
    for (let i = 0; i < (body.loops ?? 0); i += 1) client.loop(draft);
    for (const { kind, type = 0, scope = 0, content = kind === "loan" ? "read" : "owned" } of body.slots) {
        if (kind === "input" || kind === "result" || kind === "capture") client[kind](draft, type, content);
        else if (kind === "temporary") client.temporary(draft, type, scope);
        else if (kind === "error" || kind === "pending") client.error(draft, type, scope, kind === "error");
        else client[kind](draft, type, scope, content);
    }
    const block = operations => {
        operations.forEach(write);
        for (const { id } of operations) client.append(draft, id);
        return client.block(draft);
    };
    const inputs = slots => { for (const slot of slots ?? []) client.pass(draft, slot); };
    // A field is its number, what a loan refers to is `*`, `#1` is element 1 and `@1` the element at the index in slot 1. An arm
    // of a union is { arm }, and a field that several members have { shared, type, members } with [type, position] for each.
    const step = field => {
        if (field === "*") client.stepTarget(draft);
        else if (field.arm !== undefined) client.stepArm(draft, field.arm);
        else if (field.shared !== undefined) {
            for (const [type, position] of field.members) client.member(draft, type, position === null ? 0 : position + 1);
            client.stepShared(draft, field.shared, field.type);
        }
        else if (typeof field === "string") client.stepElement(draft, known, Number(field.slice(1)), field[0] === "#");
        else client.step(draft, known, field);
    };
    const place = value => {
        const [slot, ...fields] = list(value);
        client.start(draft, slot);
        for (const field of fields) step(field);
    };
    const add = {
        copy: row => { place(row.from); client.copy(draft, row.to); },
        move: row => { place(row.from); client.take(draft, row.to); },
        receive: row => { place(row.from); client.receives(draft, row.to, row.access ?? "read"); },
        pin: row => { place(row.from); client.pin(draft, row.to); },
        unpin: row => client.unpin(draft, row.from),
        lend: row => { place(row.from); client.lend(draft, row.to, row.access ?? "read"); },
        write: row => { place(row.to); client.write(draft, row.value); },
        set: row => { place(row.to); client.setConstant(draft, 0); },
        test: row => { place(row.from); client.tests(draft, row.to); },
        begin: row => client.begin(draft, row.to),
        complete: row => client.complete(draft, row.to),
        sum: row => client.sum(draft, row.to, row.left, row.right, row.checked ?? false),
        call: row => { inputs(row.inputs); client.callInstance(draft, row.to ?? null, row.instance); },
        value: row => { inputs(row.inputs); client.callValue(draft, row.to ?? null, row.callee, row.known ?? null); },
        // Each capture is the slot with its value and the place where that came from.
        close: row => {
            for (const [slot, from] of row.captures) { place(from); client.keep(draft, slot); }
            client.buildClosure(draft, row.to, row.closure);
        },
        array: row => { inputs(row.inputs); client.buildArray(draft, row.to); },
        scope: row => client.inScope(draft, row.mark, block(row.body)),
        choose: row => { const yes = block(row.yes), no = block(row.no); client.choose(draft, row.test, yes, no); },
        fixed: row => { const yes = block(row.yes), no = block(row.no); client.chooseConstant(draft, row.test ? 1 : 0, yes, no); },
        loop: row => { const first = block(row.body), step = block(row.step); client.repeat(draft, row.mark, first, step); },
        advance: row => { const end = block(row.end); client.advance(draft, row.to, row.sequence, end, row.waits === true); },
        protect: row => {
            const first = block(row.body), handler = row.handler ? block(row.handler) + 1 : 0, last = row.finalizer ? block(row.finalizer) + 1 : 0;
            client.protect(draft, first, (row.error ?? -1) + 1, handler, (row.pending ?? -1) + 1, last);
        },
        outside: row => { inputs(row.inputs); client.callExternal(draft, row.to ?? null, row.external); },
        lock: row => { inputs(row.inputs); client.callBuiltIn(draft, row.to, true); },
        share: row => { inputs(row.inputs); client.callBuiltIn(draft, row.to, false); },
        unpack: row => { for (const part of row.parts) client.part(draft, part); client.unpack(draft, row.from); },
        divide: row => {
            for (const [position, slot] of row.named) client.named(draft, position, slot);
            client.unpackList(draft, row.from, row.count ?? null, row.width, row.skipped ?? null, row.tail ?? null);
        },
        split: row => client.split(draft, row.from, row.at, row.first, row.second, row.fails ?? false),
        stop: () => client.stop(draft),
        start: () => client.starts(draft),
        yield: row => client.yields(draft, row.value),
        await: row => client.awaits(draft, row.to ?? null, row.task),
        return: row => client.leaveReturn(draft, returned(body, row)),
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
        for (const part of parts) if (row[part]) each(row[part], visit);
    }
}

export function random(seed) {
    let state = seed >>> 0;
    return () => {
        state = state + 0x6d2b79f5 >>> 0;
        let t = Math.imul(state ^ state >>> 15, state | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return (t ^ t >>> 14) >>> 0;
    };
}

// A seed always gives the same body. Slots are used inside their scope only. Instance 0 always ends normally, instance 1 can
// also fail, and instance 2 fails always. If the body builds an object, slot 0 is that object. A `simple` body has no value that
// must be finished. A `guarded` body has protected regions, and slot 0 can be the result slot of the returns outside of a finalizer.
// Those in a finalizer have one of their own. A `waiting` body is that of a task or a sequence, and has suspensions in place of
// loans. It is never a constructor or a terminal method. A `visiting`
// body has loops over sequences, which the evaluator does not run.
export function generate(seed, simple = false, guarded = false, waiting = false, visiting = true) {
    const next = random(seed), below = count => next() % count, chance = percent => below(100) < percent;
    const pick = items => items[below(items.length)];
    const building = chance(45) && !waiting, returns = guarded && !building && chance(60), terminal = !simple && !building && !returns && chance(15) && !waiting, most = simple ? 7 : failure;
    const first = building ? pick(simple ? [3, 4, 4, 5, 6, 10, 10] : [2, 3, 4, 5, 6, 8, 10]) : terminal ? 8 : below(most);
    const slots = [{ kind: building || returns ? "result" : "input", type: first }, { kind: "input", type: below(most) }, { kind: "input", type: 0 }];
    const body = { slots, scopes: 1, loops: 0, operations: [], building, terminal, waiting };
    const add = (kind, type, scope) => slots.push({ kind, type, scope }) - 1;
    const typeOf = ([slot, ...fields]) => fields.reduce((type, field) => types[type].fields[field], slots[slot].type);

    // All places that a named slot has, without the object under construction itself.
    function places(view) {
        const found = [];
        const visit = place => {
            if (!building || place[0] !== 0 || place.length > 1) found.push(place);
            types[typeOf(place)].fields.forEach((_, field) => visit([...place, field]));
        };
        for (const slot of view.names) visit([slot]);
        return found;
    }
    const movable = place => building ? place[0] !== 0 : !terminal || place[0] !== 0 || place.length > 1;

    function value(into, view, type) {
        const to = add("temporary", type, view.scope), known = places(view).filter(place => typeOf(place) === type);
        const from = known.length === 0 ? null : pick(known);
        if (type === 0 && chance(40)) into.push({ kind: "set", to });
        else if (type === 0 && from !== null && chance(60)) into.push({ kind: "copy", to, from });
        else if (type === 0 && chance(30)) into.push({ kind: "sum", to, left: value(into, view, 0), right: value(into, view, 0), checked: chance(50) });
        else if (from !== null && movable(from) && chance(45)) into.push({ kind: "move", to, from });
        else if (chance(12) && view.depth > 0) {
            const inside = { ...view, depth: view.depth - 1 };
            into.push({ kind: "choose", test: value(into, view, 0), yes: chosen(inside, to, type), no: chosen(inside, to, type) });
        } else into.push({ kind: "call", to, instance: chance(80) ? 0 : 1, inputs: chance(30) ? [value(into, view, below(most))] : [] });
        return to;
    }
    // One arm of a choice between two values.
    function chosen(view, to, type) {
        const into = [], mark = body.scopes++;
        into.push({ kind: "write", to, value: value(into, { ...view, scope: mark }, type) });
        return [{ kind: "scope", mark, body: into }];
    }
    function block(view) {
        const into = [], inside = { ...view, names: [...view.names] };
        for (let count = 1 + below(4); count > 0; count -= 1) statement(into, inside);
        return into;
    }
    function store(into, view) {
        const known = places(view).filter(place => !terminal || place[0] !== 0 || place.length > 1), own = known.filter(place => place[0] === 0), to = pick(building && chance(60) ? own : known);
        into.push({ kind: "write", value: value(into, view, typeOf(to)), to });
    }
    const sequence = waiting && chance(50);
    function suspend(into, view) {
        if (sequence) into.push({ kind: "yield", value: value(into, view, 0) });
        else into.push({ kind: "await", task: value(into, view, 1), to: chance(50) ? add("temporary", below(most), view.scope) : null });
    }
    function statement(into, view) {
        const kind = view.depth === 0 ? below(guarded ? 11 : 9) : below(guarded ? 21 : 15);
        if (waiting && [2, 7].includes(kind)) suspend(into, view);
        else if (kind > (view.depth === 0 ? 8 : 17)) leave(into, view);
        else if (kind > 14) region(into, view);
        else if (kind === 0) view.names.push(add("local", below(most), view.scope));
        else if (kind < 5) store(into, view);
        else if (kind === 5) value(into, view, below(most));
        else if (kind === 6) into.push({ kind: "call", instance: chance(60) ? 1 : 0, inputs: [value(into, view, below(most))] });
        else if (kind === 7) {
            const from = view.errors.length !== 0 && chance(30) ? [pick(view.errors)] : building && !simple && chance(10) ? [0] : pick(places(view));
            into.push({ kind: "lend", to: add("loan", typeOf(from), view.scope), from });
        } else if (kind === 8) leave(into, view);
        else if (kind < 11) {
            const mark = body.scopes++;
            into.push({ kind: "scope", mark, body: block({ ...view, depth: view.depth - 1, scope: mark }) });
        } else if (kind < 14) {
            into.push({ kind: "choose", test: value(into, view, 0), yes: arm(view), no: chance(40) ? [] : arm(view) });
        } else if (chance(20)) into.push({ kind: "fixed", test: chance(50), yes: arm(view), no: arm(view) });
        else if (visiting && chance(35)) items(into, view);
        else {
            const mark = body.loops++, scope = body.scopes++;
            const inside = { ...view, depth: view.depth - 1, scope, loops: [...view.loops, mark] }, start = [];
            start.push({ kind: "choose", test: value(start, inside, 0), yes: [{ kind: "break", mark }], no: [] });
            const step = [];
            if (chance(40)) store(step, view);
            into.push({ kind: "loop", mark, body: [{ kind: "scope", mark: scope, body: [...start, ...block(inside)] }], step });
        }
    }
    // The sequence belongs to the scope around the loop, and each item to its round.
    function items(into, view) {
        const mark = body.loops++, around = body.scopes++, scope = body.scopes++, sequence = add("kept", 1, around);
        const inside = { ...view, depth: view.depth - 1, scope, loops: [...view.loops, mark] }, type = below(most);
        const to = add("temporary", type, scope), item = add("local", type, scope);
        inside.names = [...view.names, item];
        const waits = waiting && chance(50);
        const start = [{ kind: "advance", to, sequence, waits, end: [{ kind: "break", mark }] }, { kind: "write", value: to, to: item }];
        const first = { kind: "write", value: value(into, view, 1), to: sequence };
        into.push({ kind: "scope", mark: around, body: [first, { kind: "loop", mark, body: [{ kind: "scope", mark: scope, body: [...start, ...block(inside)] }], step: [] }] });
    }
    // The error of a handler belongs to its scope. A scope that contains only the region owns the error that waits.
    function region(into, view) {
        const form = below(3), row = { kind: "protect", body: arm(view) };
        if (form !== 1) {
            const mark = body.scopes++;
            row.error = add("error", failure, mark);
            row.handler = [{ kind: "scope", mark, body: block({ ...view, depth: view.depth - 1, scope: mark, errors: [...view.errors, row.error] }) }];
        }
        if (form === 0) { into.push(row); return; }
        const mark = body.scopes++;
        row.pending = add("pending", failure, mark);
        row.finalizer = arm({ ...view, result: { slot: null } });
        into.push({ kind: "scope", mark, body: [row] });
    }
    function leave(into, view) {
        if (view.errors.length !== 0 && chance(30)) {
            const error = add("temporary", failure, view.scope);
            into.push({ kind: "move", to: error, from: [pick(view.errors)] }, { kind: "throw", error });
        } else if (view.loops.length !== 0 && chance(70)) into.push({ kind: chance(50) ? "break" : "continue", mark: pick(view.loops) });
        else if (chance(40)) into.push({ kind: "throw", error: value(into, view, 0) });
        else if (chance(40)) end(into, view);
    }
    function end(into, view) {
        if (returns) {
            const from = value(into, view, first), result = view.result;
            result.slot ??= add("result", first, 0);
            into.push({ kind: "write", value: from, to: result.slot }, { kind: "return", value: result.slot });
        } else into.push({ kind: "return" });
    }
    const arm = view => {
        const mark = body.scopes++;
        return [{ kind: "scope", mark, body: block({ ...view, depth: view.depth - 1, scope: mark }) }];
    };
    const names = returns ? [1, 2] : [0, 1, 2], root = { scope: 0, names, loops: [], errors: [], depth: 3, result: { slot: 0 } };
    if (sequence) body.operations.push({ kind: "start" });
    if (building) body.operations.push({ kind: "begin", to: 0 });
    body.operations.push(...block(root), ...block(root));
    end(body.operations, root);
    return body;
}

// Takes out what the findings name, and leaves everything else that depends on the path. False if there is nothing to change.
export function repair(body, finds) {
    let changed = false;
    const fresh = row => {
        if (row.kind === "write") Object.assign(row, { kind: "call", instance: 0, inputs: [row.value], to: null });
        else Object.assign(row, { kind: "call", instance: 0, inputs: [], from: undefined, to: row.kind === "lend" ? null : row.to });
        changed = true;
    };
    const typeOf = ([slot, ...fields]) => fields.reduce((type, field) => types[type].fields[field], body.slots[slot].type ?? 0);
    const read = ["copy", "move", "lend"], rows = new Map();
    each(body.operations, row => rows.set(row.id, row));
    for (const [code, site, related] of finds.map(item => item.split(" "))) {
        const row = rows.get(Number(site));
        if (row?.kind === "advance" && ["CLOSE01", "FINISH02"].includes(code)) {
            row.waits = false;
            changed = true;
        } else if (code === "CLOSE01") {
            Object.assign(row, { kind: "call", instance: 0, inputs: [row.task ?? row.value], to: row.to ?? null });
            changed = true;
        } else if (code === "FIELD01") {
            const field = Number(related.split(".")[1]), type = types[body.slots[0].type].fields[field];
            const to = body.slots.push({ kind: "temporary", type, scope: 0 }) - 1;
            insert(body.operations, row, [{ kind: "call", to, instance: 0, inputs: [] }, { kind: "write", to: [0, field], value: to }]);
            changed = true;
        } else if (read.includes(row?.kind) || (row?.kind === "write" && code !== "MOVE02")) fresh(row);
        else if (code === "MOVE02") {
            // Every move that can make this hole.
            each(body.operations, other => {
                if (other.kind !== "move" || list(other.from).length === 1) return;
                if ("t" + typeOf(list(other.from).slice(0, -1)) + "." + list(other.from).at(-1) === related) fresh(other);
            });
        }
    }
    return changed;
}

function insert(block, row, rows) {
    const position = block.indexOf(row);
    if (position >= 0) block.splice(position, 0, ...rows);
    else for (const other of block) for (const part of parts) if (other[part]) insert(other[part], row, rows);
}
