import { compileClient } from "../../bootstrap/client.mjs";

// The client of these tests: it checks a body, with what the test says about its types and the operations that it writes.
export const compileChecker = () =>
    compileClient("test/verify/client.tsonic.ts", {
        roots: ["test/verify/model.tsonic.ts", "test/verify/draft.tsonic.ts"],
    });

// The types of all test bodies. A type is what its owner has to do, and the types of its fields. The last one is that of errors.
export const types = [
    ["nothing"],
    ["release"],
    ["plain", 0],
    ["release", 1, 0],
    ["release", 1, 1, 1],
    ["release", 1],
    ["release", 5, 1],
    ["finish"],
    ["finish", 7, 1],
    ["plain", 2, 2],
    ["release", 1, 1, 1, 1],
    ["nothing"],
].map(([duty, ...fields]) => ({ duty, fields }));

export const failure = types.length - 1;

export function describe(client) {
    const result = client.createTypes();
    for (const { duty, fields } of types) {
        client.addType(result, duty, false, "");
        for (const field of fields) {
            client.addField(result, field, "owned");
        }
    }
    return result;
}

const parts = ["body", "handler", "finalizer", "step", "yes", "no", "end"];
const list = place => (typeof place === "number" ? [place] : place);

// The slot that a return names. Without one of its own that is the first result slot, or null.
export function returned(body, row) {
    const first = body.slots.findIndex(({ kind }) => kind === "result");
    return row.value ?? (first < 0 ? null : first);
}

// Bodies as plain objects. A slot is { kind, type, scope }, a place is a slot or [slot, ...fields], and a block is a list of
// operations. A body without a result gets the return at its end, as lowering writes it, except if it is `open`.
export function build(client, known, body) {
    const draft = prepareDraft(client, known, body);
    function write(row) {
        add[row.kind](row);
        row.id = client.operations(draft) - 1;
    }
    const block = operations => {
        operations.forEach(write);
        for (const { id } of operations) {
            client.append(draft, id);
        }
        return client.block(draft);
    };
    const add = operationHandlers(client, draft, known, body, block);
    return client.finish(draft, block(body.operations));
}

function prepareDraft(client, known, body) {
    const draft = client.createDraft(known);
    const returns = body.operations.at(-1)?.kind === "return",
        results = body.slots.some(({ kind }) => kind === "result");
    if (!body.open && !returns && !results) {
        body.operations = [...body.operations, { kind: "return" }];
    }
    for (let i = 1; i < (body.scopes ?? 1); i += 1) {
        client.scope(draft);
    }
    for (let i = 0; i < (body.loops ?? 0); i += 1) {
        client.loop(draft);
    }
    for (const { kind, type = 0, scope = 0, content = kind === "loan" ? "read" : "owned" } of body.slots) {
        if (kind === "input" || kind === "result" || kind === "capture") {
            client[kind](draft, type, content);
        } else if (kind === "temporary") {
            client.temporary(draft, type, scope);
        } else if (kind === "error" || kind === "pending") {
            client.error(draft, type, scope, kind === "error");
        } else {
            client[kind](draft, type, scope, content);
        }
    }
    return draft;
}

// A field is its number, what a loan refers to is `*`, `#1` is element 1 and `@1` the element at the index in slot 1. An arm
// of a union is { arm }, and a field that several members have { shared, type, members } with [type, position] for each.
function stepField(client, draft, known, field) {
    if (field === "*") {
        client.stepTarget(draft);
    } else if (field.arm !== undefined) {
        client.stepArm(draft, field.arm);
    } else if (field.shared !== undefined) {
        for (const [type, position] of field.members) {
            client.member(draft, type, position === null ? 0 : position + 1);
        }
        client.stepShared(draft, field.shared, field.type);
    } else if (typeof field === "string") {
        client.stepElement(draft, known, Number(field.slice(1)), field[0] === "#");
    } else {
        client.step(draft, known, field);
    }
}

function passInputs(client, draft, slots) {
    for (const slot of slots ?? []) {
        client.pass(draft, slot);
    }
}

function writePlace(client, draft, known, value) {
    const [slot, ...fields] = list(value);
    client.start(draft, slot);
    for (const field of fields) {
        stepField(client, draft, known, field);
    }
}

function operationHandlers(client, draft, known, body, block) {
    return {
        copy: row => {
            writePlace(client, draft, known, row.from);
            client.copy(draft, row.to);
        },
        move: row => {
            writePlace(client, draft, known, row.from);
            client.take(draft, row.to);
        },
        receive: row => {
            writePlace(client, draft, known, row.from);
            client.receives(draft, row.to, row.access ?? "read");
        },
        pin: row => {
            writePlace(client, draft, known, row.from);
            client.pin(draft, row.to);
        },
        unpin: row => client.unpin(draft, row.from),
        lend: row => {
            writePlace(client, draft, known, row.from);
            client.lend(draft, row.to, row.access ?? "read");
        },
        write: row => {
            writePlace(client, draft, known, row.to);
            client.write(draft, row.value);
        },
        set: row => {
            writePlace(client, draft, known, row.to);
            client.setConstant(draft, 2);
        },
        test: row => {
            writePlace(client, draft, known, row.from);
            client.tests(draft, row.to);
        },
        begin: row => client.begin(draft, row.to),
        complete: row => client.complete(draft, row.to),
        arithmetic: row => client.arithmetic(draft, row.to, row.left, row.right, row.divide ?? false),
        call: row => {
            passInputs(client, draft, row.inputs);
            client.callInstance(draft, row.to ?? null, row.instance);
        },
        value: row => {
            passInputs(client, draft, row.inputs);
            client.callValue(draft, row.to ?? null, row.callee, row.known ?? null);
        },
        // Each capture is the slot with its value and the place where that came from.
        close: row => {
            for (const [slot, from] of row.captures) {
                writePlace(client, draft, known, from);
                client.keep(draft, slot);
            }
            client.buildClosure(draft, row.to, row.closure);
        },
        array: row => {
            passInputs(client, draft, row.inputs);
            client.buildArray(draft, row.to);
        },
        scope: row => client.inScope(draft, row.mark, block(row.body)),
        choose: row => {
            const yes = block(row.yes),
                no = block(row.no);
            client.choose(draft, row.test, yes, no);
        },
        fixed: row => {
            const yes = block(row.yes),
                no = block(row.no);
            client.chooseConstant(draft, row.test ? 1 : 0, yes, no);
        },
        loop: row => {
            const first = block(row.body),
                step = block(row.step);
            client.repeat(draft, row.mark, first, step);
        },
        advance: row => {
            const end = block(row.end);
            client.advance(draft, row.to, row.sequence, end, row.waits === true);
        },
        protect: row => {
            const first = block(row.body);
            const handler = row.handler ? client.handler(draft, row.error, block(row.handler)) : null;
            const last = row.finalizer ? client.finalizer(draft, row.pending, block(row.finalizer)) : null;
            client.protect(draft, first, handler, last);
        },
        outside: row => {
            passInputs(client, draft, row.inputs);
            client.callExternal(draft, row.to ?? null, row.external);
        },
        unpack: row => {
            for (const part of row.parts) {
                client.part(draft, part);
            }
            client.unpack(draft, row.from);
        },
        divide: row => {
            for (const [position, slot] of row.named) {
                client.named(draft, position, slot);
            }
            client.unpackList(
                draft,
                row.from,
                row.count ?? null,
                row.width,
                client.otherElements(row.skipped ?? null, row.tail ?? null),
            );
        },
        split: row => {
            client.part(draft, row.first);
            client.part(draft, row.second);
            client.split(draft, row.from, row.at, row.fails ?? false);
        },
        start: () => client.starts(draft),
        yield: row => client.yields(draft, row.value),
        await: row => client.awaits(draft, row.to ?? null, row.task),
        return: row => client.leaveReturn(draft, returned(body, row)),
        break: row => client.leaveBreak(draft, row.mark),
        continue: row => client.leaveContinue(draft, row.mark),
        throw: row => client.leaveThrow(draft, row.error),
    };
}

export function each(operations, visit) {
    for (const row of operations) {
        visit(row);
        for (const part of parts) {
            if (row[part]) {
                each(row[part], visit);
            }
        }
    }
}

export function random(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), state | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return (t ^ (t >>> 14)) >>> 0;
    };
}

// A seed always gives the same body. Slots are used inside their scope only. Instance 0 always ends normally, instance 1 can
// also fail, and instance 2 fails always. If the body builds an object, slot 0 is that object. A `simple` body has no value that
// must be finished. A `guarded` body has protected regions, and slot 0 can be the result slot of the returns outside of a finalizer.
// Those in a finalizer have one of their own. A `waiting` body is that of a task or a sequence, and has suspensions in place of
// loans. It is never a constructor or a terminal method. A `visiting`
// body has loops over sequences, which the evaluator does not run.
export function generate(seed, simple = false, guarded = false, waiting = false, visiting = true) {
    const next = random(seed),
        below = count => next() % count,
        chance = percent => below(100) < percent;
    const pick = items => items[below(items.length)];
    const building = chance(45) && !waiting,
        returns = guarded && !building && chance(60),
        terminal = !simple && !building && !returns && chance(15) && !waiting,
        most = simple ? 7 : failure;
    const first = building
        ? pick(simple ? [3, 4, 4, 5, 6, 10, 10] : [2, 3, 4, 5, 6, 8, 10])
        : terminal
          ? 8
          : below(most);
    const slots = [
        { kind: building || returns ? "result" : "input", type: first },
        { kind: "input", type: below(most) },
        { kind: "input", type: 0 },
    ];
    const body = { slots, scopes: 1, loops: 0, operations: [], building, terminal, waiting };
    const context = {
        body,
        simple,
        guarded,
        waiting,
        visiting,
        building,
        returns,
        terminal,
        most,
        first,
        below,
        chance,
        pick,
        add: (kind, type, scope) => slots.push({ kind, type, scope }) - 1,
        typeOf: place => placeType(slots, place),
    };
    context.sequence = waiting && chance(50);
    const names = returns ? [1, 2] : [0, 1, 2],
        root = { scope: 0, names, loops: [], errors: [], depth: 3, result: { slot: 0 } };
    if (context.sequence) {
        body.operations.push({ kind: "start" });
    }
    if (building) {
        body.operations.push({ kind: "begin", to: 0 });
    }
    body.operations.push(...block(context, root), ...block(context, root));
    end(context, body.operations, root);
    return body;
}

const placeType = (slots, [slot, ...fields]) =>
    fields.reduce((type, field) => types[type].fields[field], slots[slot].type);

// All places that a named slot has, without the object under construction itself.
function places(ctx, view) {
    const found = [];
    const visit = place => {
        if (!ctx.building || place[0] !== 0 || place.length > 1) {
            found.push(place);
        }
        types[ctx.typeOf(place)].fields.forEach((_, field) => visit([...place, field]));
    };
    for (const slot of view.names) {
        visit([slot]);
    }
    return found;
}

function movable(ctx, place) {
    return ctx.building ? place[0] !== 0 : !ctx.terminal || place[0] !== 0 || place.length > 1;
}

function value(ctx, into, view, type) {
    const to = ctx.add("temporary", type, view.scope),
        known = places(ctx, view).filter(place => ctx.typeOf(place) === type);
    const from = known.length === 0 ? null : ctx.pick(known);
    if (type === 0 && ctx.chance(40)) {
        into.push({ kind: "set", to });
    } else if (type === 0 && from !== null && ctx.chance(60)) {
        into.push({ kind: "copy", to, from });
    } else if (type === 0 && ctx.chance(30)) {
        into.push({
            kind: "arithmetic",
            to,
            left: value(ctx, into, view, 0),
            right: value(ctx, into, view, 0),
            divide: ctx.chance(50),
        });
    } else if (from !== null && movable(ctx, from) && ctx.chance(45)) {
        into.push({ kind: "move", to, from });
    } else if (ctx.chance(12) && view.depth > 0) {
        const inside = { ...view, depth: view.depth - 1 };
        into.push({
            kind: "choose",
            test: value(ctx, into, view, 0),
            yes: chosen(ctx, inside, to, type),
            no: chosen(ctx, inside, to, type),
        });
    } else {
        into.push({
            kind: "call",
            to,
            instance: ctx.chance(80) ? 0 : 1,
            inputs: ctx.chance(30) ? [value(ctx, into, view, ctx.below(ctx.most))] : [],
        });
    }
    return to;
}

// One arm of a choice between two values.
function chosen(ctx, view, to, type) {
    const into = [],
        mark = ctx.body.scopes++;
    into.push({ kind: "write", to, value: value(ctx, into, { ...view, scope: mark }, type) });
    return [{ kind: "scope", mark, body: into }];
}

function block(ctx, view) {
    const into = [],
        inside = { ...view, names: [...view.names] };
    for (let count = 1 + ctx.below(4); count > 0; count -= 1) {
        statement(ctx, into, inside);
    }
    return into;
}

function store(ctx, into, view) {
    const known = places(ctx, view).filter(place => !ctx.terminal || place[0] !== 0 || place.length > 1),
        own = known.filter(place => place[0] === 0),
        to = ctx.pick(ctx.building && ctx.chance(60) ? own : known);
    into.push({ kind: "write", value: value(ctx, into, view, ctx.typeOf(to)), to });
}

function suspend(ctx, into, view) {
    if (ctx.sequence) {
        into.push({ kind: "yield", value: value(ctx, into, view, 0) });
    } else {
        into.push({
            kind: "await",
            task: value(ctx, into, view, 1),
            to: ctx.chance(50) ? ctx.add("temporary", ctx.below(ctx.most), view.scope) : null,
        });
    }
}

function statement(ctx, into, view) {
    const kind = view.depth === 0 ? ctx.below(ctx.guarded ? 11 : 9) : ctx.below(ctx.guarded ? 21 : 15);
    if (ctx.waiting && [2, 7].includes(kind)) {
        suspend(ctx, into, view);
    } else if (kind > (view.depth === 0 ? 8 : 17)) {
        leave(ctx, into, view);
    } else if (kind > 14) {
        region(ctx, into, view);
    } else if (kind === 0) {
        view.names.push(ctx.add("local", ctx.below(ctx.most), view.scope));
    } else if (kind < 5) {
        store(ctx, into, view);
    } else if (kind === 5) {
        value(ctx, into, view, ctx.below(ctx.most));
    } else if (kind === 6) {
        into.push({
            kind: "call",
            instance: ctx.chance(60) ? 1 : 0,
            inputs: [value(ctx, into, view, ctx.below(ctx.most))],
        });
    } else if (kind === 7) {
        const from =
            view.errors.length !== 0 && ctx.chance(30)
                ? [ctx.pick(view.errors)]
                : ctx.building && !ctx.simple && ctx.chance(10)
                  ? [0]
                  : ctx.pick(places(ctx, view));
        into.push({ kind: "lend", to: ctx.add("loan", ctx.typeOf(from), view.scope), from });
    } else if (kind === 8) {
        leave(ctx, into, view);
    } else if (kind < 11) {
        const mark = ctx.body.scopes++;
        into.push({ kind: "scope", mark, body: block(ctx, { ...view, depth: view.depth - 1, scope: mark }) });
    } else if (kind < 14) {
        into.push({
            kind: "choose",
            test: value(ctx, into, view, 0),
            yes: arm(ctx, view),
            no: ctx.chance(40) ? [] : arm(ctx, view),
        });
    } else if (ctx.chance(20)) {
        into.push({ kind: "fixed", test: ctx.chance(50), yes: arm(ctx, view), no: arm(ctx, view) });
    } else if (ctx.visiting && ctx.chance(35)) {
        items(ctx, into, view);
    } else {
        const mark = ctx.body.loops++,
            scope = ctx.body.scopes++;
        const inside = { ...view, depth: view.depth - 1, scope, loops: [...view.loops, mark] },
            start = [];
        start.push({ kind: "choose", test: value(ctx, start, inside, 0), yes: [{ kind: "break", mark }], no: [] });
        const step = [];
        if (ctx.chance(40)) {
            store(ctx, step, view);
        }
        into.push({
            kind: "loop",
            mark,
            body: [{ kind: "scope", mark: scope, body: [...start, ...block(ctx, inside)] }],
            step,
        });
    }
}

// The sequence belongs to the scope around the loop, and each item to its round.
function items(ctx, into, view) {
    const mark = ctx.body.loops++,
        around = ctx.body.scopes++,
        scope = ctx.body.scopes++,
        sequence = ctx.add("kept", 1, around);
    const inside = { ...view, depth: view.depth - 1, scope, loops: [...view.loops, mark] },
        type = ctx.below(ctx.most);
    const to = ctx.add("temporary", type, scope),
        item = ctx.add("local", type, scope);
    inside.names = [...view.names, item];
    const waits = ctx.waiting && ctx.chance(50);
    const start = [
        { kind: "advance", to, sequence, waits, end: [{ kind: "break", mark }] },
        { kind: "write", value: to, to: item },
    ];
    const first = { kind: "write", value: value(ctx, into, view, 1), to: sequence };
    into.push({
        kind: "scope",
        mark: around,
        body: [
            first,
            {
                kind: "loop",
                mark,
                body: [{ kind: "scope", mark: scope, body: [...start, ...block(ctx, inside)] }],
                step: [],
            },
        ],
    });
}

// The error of a handler belongs to its scope. A scope that contains only the region owns the error that waits.
function region(ctx, into, view) {
    const form = ctx.below(3),
        row = { kind: "protect", body: arm(ctx, view) };
    if (form !== 1) {
        const mark = ctx.body.scopes++;
        row.error = ctx.add("error", failure, mark);
        row.handler = [
            {
                kind: "scope",
                mark,
                body: block(ctx, { ...view, depth: view.depth - 1, scope: mark, errors: [...view.errors, row.error] }),
            },
        ];
    }
    if (form === 0) {
        into.push(row);
        return;
    }
    const mark = ctx.body.scopes++;
    row.pending = ctx.add("pending", failure, mark);
    row.finalizer = arm(ctx, { ...view, result: { slot: null } });
    into.push({ kind: "scope", mark, body: [row] });
}

function leave(ctx, into, view) {
    if (view.errors.length !== 0 && ctx.chance(30)) {
        const error = ctx.add("temporary", failure, view.scope);
        into.push({ kind: "move", to: error, from: [ctx.pick(view.errors)] }, { kind: "throw", error });
    } else if (view.loops.length !== 0 && ctx.chance(70)) {
        into.push({ kind: ctx.chance(50) ? "break" : "continue", mark: ctx.pick(view.loops) });
    } else if (ctx.chance(40)) {
        into.push({ kind: "throw", error: value(ctx, into, view, 0) });
    } else if (ctx.chance(40)) {
        end(ctx, into, view);
    }
}

function end(ctx, into, view) {
    if (ctx.returns) {
        const from = value(ctx, into, view, ctx.first),
            result = view.result;
        result.slot ??= ctx.add("result", ctx.first, 0);
        into.push({ kind: "write", value: from, to: result.slot }, { kind: "return", value: result.slot });
    } else {
        into.push({ kind: "return" });
    }
}

function arm(ctx, view) {
    const mark = ctx.body.scopes++;
    return [{ kind: "scope", mark, body: block(ctx, { ...view, depth: view.depth - 1, scope: mark }) }];
}

// Takes out what the findings name, and leaves everything else that depends on the path. False if there is nothing to change.
export function repair(body, finds) {
    let changed = false;
    const fresh = row => {
        if (row.kind === "write") {
            Object.assign(row, { kind: "call", instance: 0, inputs: [row.value], to: null });
        } else {
            Object.assign(row, {
                kind: "call",
                instance: 0,
                inputs: [],
                from: undefined,
                to: row.kind === "lend" ? null : row.to,
            });
        }
        changed = true;
    };
    const typeOf = ([slot, ...fields]) =>
        fields.reduce((type, field) => types[type].fields[field], body.slots[slot].type ?? 0);
    const read = ["copy", "move", "lend"],
        rows = new Map();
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
            const field = Number(related.split(".")[1]),
                type = types[body.slots[0].type].fields[field];
            const to = body.slots.push({ kind: "temporary", type, scope: 0 }) - 1;
            insert(body.operations, row, [
                { kind: "call", to, instance: 0, inputs: [] },
                { kind: "write", to: [0, field], value: to },
            ]);
            changed = true;
        } else if (read.includes(row?.kind) || (row?.kind === "write" && code !== "MOVE02")) {
            fresh(row);
        } else if (code === "MOVE02") {
            // Every move that can make this hole.
            each(body.operations, other => {
                if (other.kind !== "move" || list(other.from).length === 1) {
                    return;
                }
                if ("t" + typeOf(list(other.from).slice(0, -1)) + "." + list(other.from).at(-1) === related) {
                    fresh(other);
                }
            });
        }
    }
    return changed;
}

function insert(block, row, rows) {
    const position = block.indexOf(row);
    if (position >= 0) {
        block.splice(position, 0, ...rows);
    } else {
        for (const other of block) {
            for (const part of parts) {
                if (other[part]) {
                    insert(other[part], row, rows);
                }
            }
        }
    }
}
