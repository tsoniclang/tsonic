import { each as visit, failure, returned, types } from "./bodies.mjs";

// The answer by definition. A state is one possible world: each slot holds a real object or nothing. A body runs on the set
// of all states that can reach each point, until no loop finds a new one.
//
// An object is { type, fields, order }. `order` exists while it is built, and lists its fields in the order of arrival.
const make = type => ({ type, fields: types[type].fields.map(make) });
const duty = type => types[type].duty;
const list = place => (typeof place === "number" ? [place] : place);
const compare = (a, b) => {
    for (let i = 0; i < a.length && i < b.length; i += 1) {
        if (a[i] !== b[i]) {
            return a[i] - b[i];
        }
    }
    return a.length - b.length;
};
const least = places =>
    places.length === 0 ? null : places.reduce((best, place) => (compare(place, best) < 0 ? place : best));
const most = 300;

export class TooMany extends Error {}

class States {
    constructor(items = []) {
        this.map = new Map();
        for (const item of items) {
            this.add(item);
        }
    }
    add(state) {
        this.map.set(JSON.stringify(state), state);
        if (this.map.size > most) {
            throw new TooMany();
        }
    }
    get size() {
        return this.map.size;
    }
    all() {
        return [...this.map.values()];
    }
    with(...others) {
        return new States([this, ...others].flatMap(states => (states === null ? [] : states.all())));
    }
}

const same = value =>
    value === null
        ? null
        : {
              type: value.type,
              fields: value.fields.map(same),
              ...(value.order === undefined ? {} : { order: [...value.order] }),
          };
const clone = state => ({
    slots: state.slots.map(same),
    order: [...state.order],
    flags: [...state.flags],
    waited: state.waited.map(list => [...list]),
    closing: state.closing,
});
const eachState = (states, change) =>
    new States(
        states.all().flatMap(state => {
            const copy = clone(state),
                result = change(copy);
            return result === undefined ? [copy] : result;
        }),
    );
const at = (state, [slot, ...fields]) =>
    fields.reduce((value, field) => (value === null ? null : value.fields[field]), state.slots[slot]);
function put(state, place, value, slots) {
    const [slot, ...fields] = place;
    if (fields.length === 0) {
        state.slots[slot] = value;
        state.waited[slot] = [];
        state.order = state.order.filter(other => other !== slot);
        if (value !== null && slots[slot].kind === "temporary") {
            state.order.push(slot);
        }
        return;
    }
    const parent = at(state, place.slice(0, -1));
    if (parent.order !== undefined && value !== null && parent.fields[fields.at(-1)] === null) {
        parent.order.push(fields.at(-1));
    }
    parent.fields[fields.at(-1)] = value;
}

// The missing parts of an object, with their paths.
function holes(value, place) {
    return value.fields.flatMap((field, i) => (field === null ? [[...place, i]] : holes(field, [...place, i])));
}
// What makes a read of the place wrong in this state. A write needs only what is around the place.
function missing(state, place, stored) {
    if (state.slots[place[0]] === null) {
        return stored && place.length === 1 ? [] : [[place[0]]];
    }
    const until = stored ? place.length - 1 : place.length;
    for (let length = 2; length <= until; length += 1) {
        if (at(state, place.slice(0, length)) === null) {
            return [place.slice(0, length)];
        }
    }
    return stored ? [] : holes(at(state, place), place);
}

// Reports what is wrong with a place, and answers whether it is.
function examine(ctx, states, row, place, stored) {
    const lost = states.all().flatMap(state => missing(state, place, stored));
    const building = states.all().some(state => state.slots[place[0]]?.order !== undefined);
    if (lost.some(path => path.length === 1)) {
        if (ctx.named(place[0])) {
            ctx.find("LOCAL01", row.id, ctx.site.slot(place[0]));
        }
        return true;
    }
    if (building && place.length === 1) {
        ctx.find("FIELD03", row.id, "nowhere");
        return true;
    }
    const around = lost.filter(path => path.length <= place.length),
        first = least(around.length === 0 ? lost : around);
    if (first === null) {
        return false;
    }
    ctx.find(building && first.length === 2 ? "FIELD05" : "MOVE02", row.id, ctx.fieldSite(first));
    return true;
}

// What has to be done with one value, in the order in which it happens.
function release(value, place, found, terminal) {
    const parts = order =>
        order.forEach(i => {
            if (value.fields[i] !== null) {
                release(value.fields[i], [...place, i], found, terminal);
            }
        });
    const backwards = value.fields.map((_, i) => i).reverse();
    if (duty(value.type) === "nothing") {
        return;
    }
    if (value.order !== undefined) {
        if (value.fields.some(field => field === null) || duty(value.type) === "plain") {
            parts([...value.order].reverse());
            return;
        }
    } else if (terminal && place.length === 1 && place[0] === 0) {
        for (const i of backwards) {
            if (value.fields[i] === null && duty(types[value.type].fields[i]) !== "finish") {
                found.holes.push({ owner: [...place, i], path: [...place, i] });
            }
        }
        parts(backwards);
        return;
    } else {
        const lost = holes(value, place);
        if (lost.length !== 0) {
            found.holes.push(...lost.map(path => ({ owner: place, path })));
            return;
        }
    }
    if (duty(value.type) === "finish") {
        found.unfinished.push(place);
    } else {
        found.list.push([duty(value.type) === "plain" ? "plain" : "release", ...place]);
    }
}

// A new object is finished with all its fields.
function lacks(ctx, state, slot, row) {
    state.slots[slot].fields.forEach((field, i) => {
        if (field === null) {
            ctx.find("FIELD01", row.id, ctx.site.field(ctx.slots[slot].type, i));
        }
    });
}

// The owners of a scope: temporaries from the last one that was filled to the first one, then the named ones.
function owned(state, scope, given, slots) {
    const own = slot => slots[slot].scope === scope && state.slots[slot] !== null && slots[slot].kind !== "loan";
    const names = slots
        .map((_, slot) => slot)
        .filter(slot => slots[slot].kind !== "temporary")
        .reverse();
    return [...[...state.order].reverse(), ...names].filter(own).filter(slot => slot !== given);
}

// `abandons` is the slot of a return that waited in this scope. Another edge takes its place.
function edge(ctx, row, way) {
    return { operation: row.id, way, context: ctx.active };
}

// A resumed transfer keeps the original reason and value. The completion of
// the finalizer is the source of the next interval, including its waiting row.
function leave(ctx, states, scopes, row, { way, source }) {
    const given = row.kind === "return" ? returned(ctx.body, row) : null,
        reported = [],
        unfinished = [];
    // Control does not leave with a value that is not there.
    const refused = given !== null && !ctx.body.building && states.all().some(state => state.slots[given] === null);
    for (const { mark, id, abandons = null } of scopes) {
        const key = [mark, source.operation, source.way];
        ctx.exits.add(key.join(" "));
        const steps = ctx.answer?.exit(...key, source.context);
        for (const state of states.all()) {
            const found = { list: [], holes: [], unfinished: [] };
            if (given !== null && ctx.body.building && ctx.slots[given].scope === mark) {
                lacks(ctx, state, given, row);
            }
            if (abandons !== null && state.slots[abandons] !== null) {
                release(state.slots[abandons], [abandons], found, ctx.body.terminal);
            }
            owned(state, mark, given, ctx.slots).forEach(slot => {
                const before = found.holes.length;
                release(state.slots[slot], [slot], found, ctx.body.terminal);
                found.holes
                    .slice(before)
                    .forEach(hole =>
                        reported.push({ depth: scopes.findIndex(scope => scope.mark === mark), slot, ...hole }),
                    );
            });
            for (const path of found.unfinished) {
                const where = way !== "completed" ? row.id : ctx.named(path[0]) ? "}" + id : ctx.filler.get(path[0]);
                unfinished.push({
                    path,
                    where,
                    related:
                        path.length > 1 ? ctx.fieldSite(path) : (ctx.site.slot(path[0]) ?? ctx.filler.get(path[0])),
                });
            }
            if (ctx.answer !== null) {
                judge(ctx, steps, state, found.list, key.join(" "));
            }
        }
        if (abandons !== null) {
            states = eachState(states, state => {
                put(state, [abandons], null, ctx.slots);
                for (const { flag, place } of steps ?? []) {
                    if (flag !== null && place?.[0] === abandons) {
                        state.flags[flag] = false;
                    }
                }
            });
        }
    }
    if (refused) {
        return states;
    }
    // An owner with a hole on some path is only reported for the hole.
    for (const { path, where, related } of unfinished) {
        if (!reported.some(({ owner }) => compare(owner, path) === 0)) {
            ctx.find("FINISH02", where, related);
        }
    }
    if (reported.length === 0) {
        return states;
    }
    const depth = Math.min(...reported.map(item => item.depth)),
        near = reported.filter(item => item.depth === depth);
    const slot = near
        .map(item => item.slot)
        .reduce((best, other) => (sooner(other, best, ctx.slots, ctx.filler) ? other : best));
    const path = least(near.filter(item => item.slot === slot).map(item => item.path));
    ctx.find(
        "MOVE02",
        way !== "completed" ? row.id : ctx.named(slot) ? "}" + scopes[depth].id : ctx.filler.get(slot),
        ctx.fieldSite(path),
    );
    return states;
}
// The order of two owners of the same scope.
function sooner(a, b, slots, filler) {
    const loose = [a, b].map(slot => slots[slot].kind === "temporary");
    if (loose[0] !== loose[1]) {
        return loose[0];
    }
    return loose[0] ? filler.get(a) > filler.get(b) : a > b;
}

const compareTexts = (a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);
// A change belongs to the action that consumed its part. A later
// selection on the same route sees the new flags, including in a shared tail.
const select = (answer, steps, flags) =>
    steps.flatMap(step => {
        if (step.first !== undefined) {
            return select(answer, flags[step.flag] ? step.first : step.second, flags);
        }
        if (step.flag !== null && !flags[step.flag]) {
            return [];
        }
        changeFlags(answer, flags, answer.action(step), "end");
        return [[step.plain ? "plain" : "release", ...step.place]];
    });
function judge(ctx, steps, state, wanted, where) {
    const got = select(ctx.answer, steps, [...state.flags]);
    const sorted = items => [
        items.filter(([kind]) => kind !== "plain"),
        items.filter(([kind]) => kind === "plain").sort(compareTexts),
    ];
    const left = JSON.stringify(sorted(got)),
        right = JSON.stringify(sorted(wanted));
    if (left !== right) {
        ctx.wrong.push(where + ": " + left + " instead of " + right + " in " + JSON.stringify(state));
    }
}

// Changes at the same site all consult its incoming flags.
function changeFlags(answer, flags, operation, way, context = null) {
    const before = [...flags];
    answer.flags.forEach(({ changes }, flag) => {
        for (const change of changes) {
            if (
                change.operation !== operation ||
                change.way !== way ||
                change.context !== context ||
                (change.unless !== null && before[change.unless])
            ) {
                continue;
            }
            flags[flag] = change.value;
        }
    });
}
function pass(ctx, states, row, way) {
    if (ctx.answer === null) {
        return states;
    }
    // The same write can have different installations in different finalizer
    // visits. Changes belong to the selected action, then to its own edge.
    const store = row.kind === "write" || row.kind === "set";
    const install = store ? ctx.answer.install(row.id, ctx.active) : null;
    const context = ctx.answer.contextKey(ctx.active);
    return eachState(states, state => {
        if (install !== null) {
            changeFlags(ctx.answer, state.flags, install, "install");
        }
        changeFlags(ctx.answer, state.flags, row.id, way, context);
    });
}
function enter(ctx, states, scope) {
    if (ctx.answer === null) {
        return states;
    }
    return eachState(states, state =>
        ctx.answer.flags.forEach((flag, i) => {
            if (flag.scope === scope) {
                state.flags[i] = flag.start;
            }
        }),
    );
}
function forget(states, scope, slots) {
    return eachState(states, state =>
        slots.forEach((slot, i) => {
            if (slot.scope === scope) {
                put(state, [i], null, slots);
            }
        }),
    );
}

// Goes outwards until the edge arrives or waits, or leaves the body. `goal` is a throw, a return or a jump.
function depart(ctx, states, { row, way, open, goal, source = edge(ctx, row, way) }) {
    let segment = [],
        abandons = null,
        closing = goal.closing === true;
    const flush = () => {
        states = leave(ctx, states, segment, row, { way, source });
        for (const { mark } of segment) {
            states = forget(states, mark, ctx.slots);
        }
    };
    for (let position = open.length - 1; position >= 0; position -= 1) {
        const item = open[position];
        if (item.scope !== undefined) {
            segment.push({ mark: item.scope, id: item.id, abandons });
            abandons = null;
        } else if (item.loop !== undefined) {
            if (goal.mark !== item.loop) {
                continue;
            }
            flush();
            item[goal.kind + "s"] = states.with(item[goal.kind + "s"]);
            return;
        } else if (item.part === "finalizer") {
            abandons = item.returned;
            closing ||= item.closing;
        } else if (goal.kind === "throw" && !closing && item.part === "body" && item.region.handler) {
            flush();
            item.caught = states.with(item.caught);
            return;
        } else if (item.region.finalizer) {
            flush();
            item.waits.push({ states, row, way, source, goal: { kind: goal.kind, mark: goal.mark, closing } });
            return;
        }
    }
    flush();
}
// Everything that waits goes through the finalizer alone.
function protect(ctx, row, states, open) {
    const item = { region: row, part: "body", caught: null, waits: [] },
        inside = [...open, item],
        ends = [run(ctx, row.body, states, inside)];
    if (item.caught !== null) {
        item.part = "handler";
        ends.push(
            run(
                ctx,
                row.handler,
                eachState(item.caught, state => put(state, [row.error], make(failure), ctx.slots)),
                inside,
            ),
        );
    }
    const normal = ends.filter(end => end !== null);
    if (!row.finalizer) {
        return normal.length === 0 ? null : normal[0].with(normal[1] ?? null);
    }
    item.part = "finalizer";
    let after = null;
    for (const [index, end] of ends.entries()) {
        if (end === null) {
            continue;
        }
        const last = (index === 0 ? row.body : row.handler).at(-1);
        item.waits.push({ states: end, source: edge(ctx, last, "completed") });
    }
    for (const wait of item.waits) {
        // The return that waits, if it is one.
        item.returned = wait.goal?.kind === "return" && !ctx.body.building ? returned(ctx.body, wait.row) : null;
        item.closing = wait.goal?.closing === true;
        const failing = wait.goal?.kind === "throw";
        const outer = ctx.active;
        if (ctx.answer !== null) {
            ctx.active = ctx.answer.enter(row.id, wait.source);
        }
        let end = run(
            ctx,
            row.finalizer,
            eachState(wait.states, state => {
                if (failing) {
                    put(state, [row.pending], make(failure), ctx.slots);
                }
                if (item.closing) {
                    state.closing ??= row.id;
                }
            }),
            inside,
        );
        const source = edge(ctx, row.finalizer.at(-1), "completed");
        ctx.active = outer;
        if (end === null) {
            continue;
        }
        if (failing) {
            end = eachState(end, state => put(state, [row.pending], null, ctx.slots));
        }
        if (wait.row === undefined) {
            after = end.with(after);
        } else {
            depart(ctx, end, { row: wait.row, way: wait.way, open, goal: wait.goal, source });
        }
    }
    return after;
}

function run(ctx, block, states, open) {
    for (const row of block) {
        if ((ctx.steps += 1) > 20000) {
            throw new TooMany();
        }
        if (states === null) {
            return null;
        }
        states = one(ctx, row, states, open);
    }
    return states;
}
const taken = row =>
    ({
        write: () => [row.value],
        call: () => row.inputs ?? [],
        value: () => [row.callee, ...(row.inputs ?? [])],
        throw: () => [row.error],
        advance: () => [row.sequence],
        await: () => [row.task],
        yield: () => [row.value],
    })[row.kind]?.() ?? [];
const read = row => ({ arithmetic: () => [row.left, row.right], choose: () => [row.test] })[row.kind]?.() ?? [];

const suspends = row => ["start", "await", "yield"].includes(row.kind) || row.waits === true;
const always = (slots, slot) =>
    ["pending", "result", "loan", "kept"].includes(slots[slot].kind) || duty(slots[slot].type) === "release";
// Every value that the operation needs was there at the suspensions that it has seen.
function need(ctx, states, row) {
    const places = [row.from, ["write", "set"].includes(row.kind) && list(row.to).length > 1 ? row.to : undefined];
    const used = [
        ...taken(row),
        ...read(row),
        ...places.filter(place => place !== undefined).map(place => list(place)[0]),
    ];
    if (row.kind === "complete") {
        used.push(row.to);
    }
    for (const state of states.all()) {
        for (const slot of used) {
            for (const cut of state.waited[slot]) {
                ctx.live.add(cut + " " + slot);
            }
        }
    }
}
function suspend(ctx, states, row) {
    return eachState(states, state => {
        if (state.closing !== null) {
            ctx.find("CLOSE01", row.id, "");
            ctx.closings.add(state.closing);
        }
        state.slots.forEach((value, slot) => {
            if (value === null) {
                return;
            }
            if (always(ctx.slots, slot)) {
                ctx.live.add(row.id + " " + slot);
            }
            state.waited[slot] = [...new Set([...state.waited[slot], row.id])].sort((a, b) => a - b);
        });
    });
}

function settleOutcome(ctx, row, fails, next) {
    const before = ctx.outcomes.get(row.id) ?? [false, false];
    ctx.outcomes.set(row.id, [fails || before[0], next !== null || before[1]]);
    return next;
}

function one(ctx, row, states, open) {
    const lacking = [...taken(row), ...read(row)].some(slot => states.all().some(state => state.slots[slot] === null));
    if (row.kind === "scope") {
        let after = run(ctx, row.body, enter(ctx, states, row.mark), [...open, { scope: row.mark, id: row.id }]);
        if (after !== null) {
            if (row.body.length !== 0) {
                const last = row.body.at(-1);
                leave(ctx, after, [{ mark: row.mark, id: row.id }], last, {
                    way: "completed",
                    source: edge(ctx, last, "completed"),
                });
            }
            after = forget(after, row.mark, ctx.slots);
        }
        return settleOutcome(ctx, row, false, after);
    }
    if (row.kind === "choose") {
        const yes = run(ctx, row.yes, states, open),
            no = run(ctx, row.no, states, open);
        return settleOutcome(ctx, row, false, yes === null ? no : yes.with(no));
    }
    if (row.kind === "fixed") {
        return settleOutcome(ctx, row, false, run(ctx, row.test ? row.yes : row.no, states, open));
    }
    if (row.kind === "loop") {
        return settleOutcome(ctx, row, false, repeat(ctx, row, states, open));
    }
    if (row.kind === "protect") {
        return settleOutcome(ctx, row, false, protect(ctx, row, states, open));
    }

    need(ctx, states, row);
    let refused = lacking;
    const place = row.from ?? row.to,
        stored = ["write", "set"].includes(row.kind);
    if (row.from !== undefined || stored) {
        refused = examine(ctx, states, row, list(place), stored) || refused;
    }
    if (stored && !refused) {
        refused = overwrite(ctx, states, row, list(row.to));
    }
    if (row.kind === "complete") {
        for (const state of states.all()) {
            lacks(ctx, state, row.to, row);
        }
    }
    states = eachState(states, state => {
        for (const slot of taken(row)) {
            put(state, [slot], null, ctx.slots);
        }
    });
    if (row.kind === "move") {
        states = eachState(states, state => {
            if (!refused) {
                put(state, list(row.from), null, ctx.slots);
            }
        });
    }
    if (row.kind === "return" || row.kind === "throw") {
        depart(ctx, states, { row, way: "left", open, goal: row });
        return settleOutcome(ctx, row, row.kind === "throw", null);
    }
    if (row.kind === "break" || row.kind === "continue") {
        depart(ctx, states, { row, way: "left", open, goal: row });
        return settleOutcome(ctx, row, false, null);
    }
    if (suspends(row)) {
        states = suspend(ctx, states, row);
        depart(ctx, pass(ctx, states, row, "closed"), {
            row,
            way: "closed",
            open,
            goal: { kind: "close", closing: true },
        });
    }
    if (row.kind === "advance") {
        return advance(ctx, row, states, open, lacking);
    }
    const call =
        row.kind === "call"
            ? ctx.instances[row.instance]
            : { fails: row.kind === "value" || row.kind === "await" || row.divide === true, completes: true };
    if (call.fails) {
        depart(ctx, pass(ctx, states, row, "failed"), { row, way: "failed", open, goal: { kind: "throw" } });
    }
    if (!call.completes) {
        return settleOutcome(ctx, row, call.fails, null);
    }
    return settleOutcome(ctx, row, call.fails, pass(ctx, give(ctx, row, states, refused), row, "completed"));
}

function advance(ctx, row, states, open, lacking) {
    // Nobody could finish an item that is left behind.
    if (row.waits && duty(ctx.slots[row.to].type) === "finish") {
        ctx.find("FINISH02", row.id, "t150.0");
    }
    // An error, the end, and an item. Only with an item the sequence is there again.
    depart(ctx, pass(ctx, states, row, "failed"), { row, way: "failed", open, goal: { kind: "throw" } });
    const end = run(ctx, row.end, pass(ctx, states, row, "ended"), open);
    // A refused sequence stays away, and so does its item.
    const back = lacking
        ? states
        : eachState(give(ctx, row, states, false), state =>
              put(state, [row.sequence], make(ctx.slots[row.sequence].type), ctx.slots),
          );
    const next = pass(ctx, back, row, "completed");
    return settleOutcome(ctx, row, true, end === null ? next : next.with(end));
}

function overwrite(ctx, states, row, place) {
    const present = states.all().filter(state => at(state, place) !== null);
    const lost = least(present.flatMap(state => holes(at(state, place), place)));
    if (lost !== null) {
        ctx.find("MOVE02", row.id, ctx.fieldSite(lost));
        return true;
    }
    for (const state of states.all()) {
        const found = { list: [], holes: [], unfinished: [] },
            old = at(state, place);
        if (old !== null) {
            release(old, place, found, ctx.body.terminal);
        }
        if (found.unfinished.length !== 0) {
            ctx.find("FINISH02", row.id, place.length > 1 ? ctx.fieldSite(place) : (ctx.site.slot(place[0]) ?? row.id));
        }
        if (ctx.answer !== null) {
            judge(ctx, ctx.answer.previous(row.id, ctx.active), state, found.list, row.id + " before");
        }
    }
    return false;
}

function give(ctx, row, states, refused) {
    // A missing field was reported, and is not missing any more.
    if (row.kind === "complete") {
        return eachState(states, state => {
            const value = state.slots[row.to];
            delete value.order;
            value.fields = value.fields.map((field, i) => field ?? make(types[value.type].fields[i]));
        });
    }
    if (row.to === undefined || row.to === null) {
        return states;
    }
    const place = list(row.to),
        type = ctx.typeOf(place);
    return eachState(states, state => {
        const old = clone(state);
        if (place.length > 1 && at(state, place.slice(0, -1)) === null) {
            return;
        }
        // What is there stays there if the operation is refused.
        if (refused && at(state, place) !== null) {
            return;
        }
        put(
            state,
            place,
            row.kind === "begin" ? { type, fields: types[type].fields.map(() => null), order: [] } : make(type),
            ctx.slots,
        );
        return refused ? [state, old] : [state];
    });
}

function repeat(ctx, row, states, open) {
    const before = ctx.finds.length,
        waits = open.filter(item => item.waits !== undefined).map(item => [item, item.waits.length]);
    for (let head = states; ;) {
        // Only the last round counts. It has seen every state of the earlier ones.
        ctx.finds.length = before;
        for (const [item, length] of waits) {
            item.waits.length = length;
        }
        const item = { loop: row.mark, breaks: null, continues: null },
            inside = [...open, item];
        const end = run(ctx, row.body, head, inside);
        const start = end === null ? item.continues : end.with(item.continues);
        const back = start === null ? null : run(ctx, row.step, start, inside);
        const next = head.with(back);
        if (next.size === head.size) {
            return item.breaks;
        }
        head = next;
    }
}

// A body with suspensions can be closed at each of them. For each slot a state has the suspensions that its value has seen.
// `closing` is the first region whose finalizer has run because the body was closed.
//
// `flags` are the flags of an accepted answer. Then each state also has their values, and `lists` gets for each way out and
// for each write what is really released and what the flags select.
export function owners(body, instances, answer = null) {
    const finds = [],
        exits = new Set(),
        outcomes = new Map(),
        wrong = [],
        live = new Set(),
        closings = new Set();
    const slots = body.slots.map(slot => ({ type: 0, scope: 0, ...slot }));
    const named = slot => ["input", "local", "error"].includes(slots[slot].kind);
    // The last operation that fills each slot as a whole, in the order of the text.
    const filler = new Map();
    visit(body.operations, ({ kind, to, id }) => {
        if (kind !== "complete" && to !== undefined && to !== null && list(to).length === 1) {
            filler.set(list(to)[0], Math.max(id, filler.get(list(to)[0]) ?? 0));
        }
    });
    const site = {
        slot: slot => (named(slot) ? "s" + slot : null),
        field: (type, field) => "t" + type + "." + field,
    };
    const typeOf = ([slot, ...fields]) => fields.reduce((type, field) => types[type].fields[field], slots[slot].type);
    const fieldSite = place => site.field(typeOf(place.slice(0, -1)), place.at(-1));
    const find = (code, at, related) => finds.push([code, at, related ?? at].join(" "));
    const context = {
        body,
        instances,
        answer,
        slots,
        finds,
        exits,
        outcomes,
        wrong,
        live,
        closings,
        named,
        filler,
        site,
        typeOf,
        fieldSite,
        find,
        active: answer?.root,
        steps: 0,
    };
    const start = {
        slots: slots.map(({ kind, type }) => (kind === "input" ? make(type) : null)),
        order: [],
        flags: answer === null ? [] : answer.flags.map(() => false),
        waited: slots.map(() => []),
        closing: null,
    };
    run(context, body.operations, enter(context, new States([start]), 0), [{ scope: 0, id: null }]);
    // A body is asked about closing if its owners are in order.
    const others = finds.filter(item => !item.startsWith("CLOSE01"));
    return {
        finds: [...new Set(others.length === 0 ? finds : others)].sort(),
        exits: [...exits].sort(),
        outcomes,
        wrong,
        live,
        closings,
    };
}
