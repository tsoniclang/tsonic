import { returned } from "./bodies.mjs";

// Random bodies with loans, and a second way to find what is wrong with them.
const int = 0, pair = 1, editor = 2, view = 3, guard = 4, outer = 5;

// A field is [type, content].
export const loanTypes = [
    { duty: "nothing", fields: [] },
    { duty: "plain", fields: [[int, "owned"], [int, "owned"]] },
    { duty: "plain", fields: [[int, "mut"]] },
    { duty: "plain", fields: [[int, "read"], [int, "read"]] },
    { duty: "release", fields: [[int, "mut"]] },
    { duty: "plain", fields: [[editor, "owned"], [int, "owned"]] },
    { duty: "release", fields: [[int, "owned"]] },
    { duty: "plain", array: true, fields: [[int, "read"]] },
    { duty: "plain", array: true, fields: [[int, "owned"]] },
    { duty: "plain", array: true, fields: [[editor, "owned"]] },
    // A union, and a class with shared objects. No random body has one.
    { duty: "plain", array: true, fields: [] },
    { duty: "plain", trait: "reference", fields: [[editor, "owned"]] },
    // A record of two editors.
    { duty: "plain", trait: "together", fields: [[editor, "owned"], [editor, "owned"]] },
];

// What the signature of each instance says: [result, input, source, access]. Instance 0 takes everything and lends nothing.
export const promises = {
    1: [[0, 0, null, "mut"]],
    2: [[0, 0, null, "read"], [1, 1, null, "read"]],
    3: [[0, 0, null, "mut"]],
    4: [[null, 0, null, "mut"]],
    5: [[null, 0, 0, "read"], [null, 0, 1, "read"]],
    6: [[null, 0, null, "mut"], [null, 1, null, "mut"]],
    7: [[null, 0, 0, "mut"]],
    8: [[0, 0, 0, "mut"]],
    // The body itself, if it returns a loan.
    9: [[null, 0, null, "mut"]],
};
const signatures = {
    1: { inputs: [[int, "mut"]], result: [editor, "owned"] },
    2: { inputs: [[int, "read"], [int, "read"]], result: [view, "owned"] },
    3: { inputs: [[int, "mut"]], result: [guard, "owned"] },
    4: { inputs: [[pair, "mut"]], result: [int, "mut"] },
    5: { inputs: [[view, "read"]], result: [int, "read"] },
    6: { inputs: [[int, "mut"], [int, "mut"]], result: [int, "mut"] },
    7: { inputs: [[editor, "owned"]], result: [int, "mut"] },
    8: { inputs: [[editor, "owned"]], result: [outer, "owned"] },
};

export function describeLoans(client) {
    const types = client.createTypes();
    for (const { duty, array = false, trait = "", fields } of loanTypes) {
        client.addType(types, duty, array, trait);
        for (const [type, content] of fields) client.addField(types, type, content);
    }
    for (const [instance, rows] of Object.entries(promises)) for (const row of rows) client.addPromise(types, Number(instance), ...row);
    return types;
}

const same = (one, other) => one[0] === other[0] && one[1] === other[1];

// Inputs are a lent pair, a lent editor and a view. Slot 3 is the result slot of the returns outside of a finalizer, if there is one.
// A `guarded` body has protected regions and more ways out.
export function generateLoans(random, guarded = false) {
    const below = count => random() % count, chance = percent => below(100) < percent, pick = items => items[below(items.length)];
    const returns = chance(35);
    const slots = [{ kind: "input", type: pair, content: "mut" }, { kind: "input", type: editor, content: "mut" }, { kind: "input", type: view }];
    if (returns) slots.push({ kind: "result", type: int, content: "mut" });
    const body = { slots, scopes: 1, loops: 0, operations: [] };
    const add = (kind, type, content, scope) => slots.push({ kind: kind === "temporary" && content !== "owned" ? "loan" : kind, type, content, scope }) - 1;

    // Everything that a named slot leads to, with what it is and whether it can be changed.
    function places(view) {
        const found = [];
        const visit = (place, [type, content], changes) => {
            found.push({ place, is: [type, content], changes });
            const inside = content === "owned" ? place : [...place, "*"], can = content === "owned" ? changes : content === "mut" && changes;
            if (content !== "owned") found.push({ place: inside, is: [type, "owned"], changes: can });
            if (!loanTypes[type].array) loanTypes[type].fields.forEach((field, position) => visit([...inside, position], field, can));
        };
        for (const slot of view.names) visit([slot], [slots[slot].type, slots[slot].content ?? "owned"], true);
        return found;
    }
    function lent(into, view, [type, content]) {
        const from = places(view).filter(row => row.is[1] === "owned" && row.is[0] === type && (content === "read" || row.changes));
        if (from.length === 0) return null;
        const to = add("temporary", type, content, view.scope);
        into.push({ kind: "lend", to, from: pick(from).place, access: content });
        return to;
    }
    // A value or a loan in a temporary. Null if nothing gives one.
    function value(into, view, want, depth = 2) {
        const [type, content] = want;
        const makers = Object.keys(signatures).filter(name => same(signatures[name].result, want));
        const names = view.own.filter(slot => same([slots[slot].type, slots[slot].content ?? "owned"], want));
        if (content === "owned" && names.length !== 0 && type !== int && chance(35)) {
            const slot = pick(names), to = add("temporary", type, content, view.scope);
            for (const list of [view.own, view.names]) list.splice(list.indexOf(slot), 1);
            into.push({ kind: "move", to, from: [slot] });
            return to;
        }
        if (depth > 0 && makers.length !== 0 && (content === "owned" || chance(40))) {
            const instance = Number(pick(makers)), inputs = [];
            for (const input of signatures[instance].inputs) inputs.push(value(into, view, input, depth - 1));
            if (inputs.every(input => input !== null)) {
                const to = add("temporary", type, content, view.scope);
                into.push({ kind: "call", to, instance, inputs });
                return to;
            }
            for (const input of inputs) if (input !== null) into.push({ kind: "call", instance: 0, inputs: [input] });
            return content === "owned" ? null : lent(into, view, want);
        }
        if (content !== "owned") return lent(into, view, want);
        if (type === int && chance(70)) {
            const from = places(view).filter(row => same(row.is, want));
            if (from.length !== 0) {
                const to = add("temporary", type, content, view.scope);
                into.push({ kind: "copy", to, from: pick(from).place });
                return to;
            }
        }
        if (type !== int && type !== pair) return null;
        const to = add("temporary", type, content, view.scope);
        into.push(type === int ? { kind: "set", to } : { kind: "call", to, instance: 0, inputs: [] });
        return to;
    }
    const kinds = [[int, "owned"], [pair, "owned"], [editor, "owned"], [view, "owned"], [guard, "owned"], [outer, "owned"], [int, "mut"], [int, "read"], [pair, "mut"], [editor, "mut"], [view, "read"]];
    function statement(into, view) {
        const choice = view.depth === 0 ? below(guarded ? 12 : 10) : below(guarded ? 21 : 14);
        if (choice > (view.depth === 0 ? 9 : 17)) leave(into, view);
        else if (choice > 13) region(into, view);
        else if (choice < 4) {
            const want = pick(kinds), from = value(into, view, want);
            if (from === null) return;
            const to = add("local", want[0], want[1], view.scope);
            into.push({ kind: "write", to, value: from });
            view.names.push(to);
            view.own.push(to);
        } else if (choice < 7) {
            const to = pick(places(view).filter(row => row.is[1] === "owned" && row.changes)), field = to.place.length > 1 && to.place.at(-1) !== "*";
            const base = field && places(view).find(row => key(row.place) === key(to.place.slice(0, -1)));
            const pin = field && chance(50) ? add("temporary", base.is[0], "read", view.scope) : null;
            if (pin !== null) into.push({ kind: "pin", to: pin, from: base.place });
            const from = value(into, view, to.is);
            if (pin !== null) into.push({ kind: "unpin", from: pin });
            // Moving the value can have taken the place away.
            if (from !== null && view.names.includes(to.place[0])) into.push({ kind: "write", to: to.place, value: from });
            else if (from !== null) into.push({ kind: "call", instance: 0, inputs: [from] });
        } else if (choice < 10) {
            const inputs = [value(into, view, pick(kinds)), chance(50) ? value(into, view, pick(kinds)) : null].filter(input => input !== null);
            into.push({ kind: "call", instance: 0, inputs });
        } else if (choice < 12) into.push({ kind: "choose", test: value(into, view, [int, "owned"]), yes: arm(view), no: chance(50) ? [] : arm(view) });
        else if (choice === 12) into.push(...arm(view));
        else {
            const mark = body.loops++, scope = body.scopes++, inside = { ...view, names: [...view.names], own: [], scope, depth: view.depth - 1 }, start = [];
            inside.loops = [...view.loops, mark];
            start.push({ kind: "choose", test: value(start, inside, [int, "owned"]), yes: [{ kind: "break", mark }], no: [] });
            into.push({ kind: "loop", mark, step: [], body: [{ kind: "scope", mark: scope, body: [...start, ...block(inside)] }] });
        }
    }
    function block(view) {
        const into = [];
        for (let count = 1 + below(4); count > 0; count -= 1) statement(into, view);
        return into;
    }
    function arm(view) {
        const mark = body.scopes++;
        return [{ kind: "scope", mark, body: block({ ...view, names: [...view.names], own: [], scope: mark, depth: view.depth - 1 }) }];
    }
    function region(into, view) {
        const form = below(3), row = { kind: "protect", body: arm(view) };
        if (form !== 1) {
            row.handler = arm(view);
            row.error = add("error", int, "owned", row.handler[0].mark);
        }
        if (form === 0) { into.push(row); return; }
        const mark = body.scopes++;
        row.pending = add("pending", int, "owned", mark);
        row.finalizer = arm({ ...view, result: { slot: null } });
        into.push({ kind: "scope", mark, body: [row] });
    }
    function leave(into, view) {
        if (view.loops.length !== 0 && chance(40)) into.push({ kind: "break", mark: pick(view.loops) });
        else if (chance(40)) into.push({ kind: "throw", error: value(into, view, [int, "owned"]) });
        else end(into, view);
    }
    function end(into, view) {
        const from = returns ? value(into, view, [int, "mut"]) : null;
        if (returns && from === null) into.push({ kind: "throw", error: value(into, view, [int, "owned"]) });
        else if (from === null) into.push({ kind: "return" });
        else {
            view.result.slot ??= add("result", int, "mut", 0);
            into.push({ kind: "write", to: view.result.slot, value: from }, { kind: "return", value: view.result.slot });
        }
    }
    const root = { names: [0, 1, 2], own: [], scope: 0, depth: 2, loops: [], result: { slot: 3 } };
    body.operations.push(...block(root), ...block(root));
    end(body.operations, root);
    return body;
}

export class TooManyPaths extends Error {}

const key = place => place.join(".");
const starts = (long, short) => short.length <= long.length && short.every((step, i) => step === long[i]);
// Storage behind a loan of the caller is not a part of the place that holds the loan.
const part = (long, short) => starts(long, short) && !long.slice(short.length).includes("*");
const overlap = (one, other) => part(one, other) || part(other, one);

// Runs every path. A loan is an object that knows what it depends on, through which loans it was made, and where these were.
// An access kills the loans that do not allow it, and the first use of a dead loan ends the path. The answer has the code and
// the place of these first findings, and whether some write came to different places on different paths.
export function lendings(body, most = 4000) {
    const { slots } = body, finds = new Set(), targets = new Map();
    const scopeOf = slot => slots[slot].scope ?? 0, isNamed = slot => !["temporary", "loan", "result", "pending"].includes(slots[slot].kind);
    const given = slot => slots[slot].kind === "input";
    let paths = 0;

    const positions = (type, path = []) => loanTypes[type].fields.flatMap(([field, content], i) =>
        content === "owned" ? positions(field, [...path, i]) : [[...path, i]]);
    const inside = slot => (slots[slot].content ?? "owned") === "owned" ? positions(slots[slot].type) : [[]];

    class State {
        constructor(from) {
            this.cells = new Map(from?.cells);
            this.dead = new Map(from?.dead);
            this.fills = from ? [...from.fills] : [];
        }
        // The loan in a cell. What the caller has put there is made when somebody looks at it.
        at(place) {
            const name = key(place);
            if (!this.cells.has(name)) {
                const from = typeAt(place);
                this.cells.set(name, given(place[0]) && from ? { entries: [{ place: [...place, "*"], changes: from.content === "mut", through: [] }], root: place[0] } : null);
            }
            return this.cells.get(name);
        }
    }
    // Which loan is in the cell, by the types.
    function typeAt([slot, ...steps]) {
        let type = slots[slot].type, content = slots[slot].content ?? "owned";
        for (const step of steps) {
            if (step === "*") content = "owned";
            else [type, content] = loanTypes[type].fields[step];
        }
        return { type, content };
    }

    class Bad extends Error {
        constructor(finds) { super(); this.finds = finds; }
    }

    // All loans of the state with their cells.
    const loans = state => [...state.cells].filter(([, loan]) => loan !== null).map(([name, loan]) => ({ cell: name.split(".").map(step => step === "*" ? step : Number(step)), loan }));

    function touch(state, place, changes, used, id, whole = true) {
        for (const { loan } of loans(state)) {
            if (used.includes(loan) || state.dead.has(loan)) continue;
            // A held place breaks if it is changed as a whole or with something around it.
            const hit = loan.entries.some(entry => entry.pin ? changes && whole && (part(entry.place, place) || entry.through.some(link => overlap(link.cell, place))) : (changes || entry.changes) && (overlap(entry.place, place)
                || (whole && entry.through.some(link => overlap(link.cell, place)))));
            if (hit) state.dead.set(loan, id);
        }
    }
    // Everything that has to live for a use of the loan.
    function needs(state, loan, seen = new Set()) {
        if (loan === null || seen.has(loan)) return seen;
        seen.add(loan);
        for (const entry of loan.entries) {
            for (const link of entry.through) needs(state, link.loan, seen);
            for (const other of loans(state)) if (part(other.cell, entry.place)) needs(state, other.loan, seen);
        }
        return seen;
    }
    function use(state, loan, user, id) {
        if (loan === null) return;
        const dead = [...needs(state, loan)].filter(other => state.dead.has(other));
        if (dead.length === 0) return;
        const since = isNamed(user) ? -1 : filler(state, user);
        const fresh = dead.filter(other => state.dead.get(other) > since);
        if (fresh.length === 0) return;
        throw new Bad(fresh.map(other => ({ kills: state.dead.get(other), use: String(isNamed(user) ? id : since), root: other.root })));
    }
    const filler = (state, slot) => state.fills.findLast(([other]) => other === slot)?.[1] ?? -1;

    // The places that a path of steps comes to, each with the loans on the way.
    function reach(state, place, id, uses = true) {
        let ends = [{ place: [place[0]], used: [], links: [] }];
        const crossed = [];
        for (const step of place.slice(1)) {
            if (step !== "*") ends = ends.map(end => ({ ...end, place: [...end.place, step] }));
            else ends = ends.flatMap(end => {
                const loan = state.at(end.place);
                if (loan === null) return [];
                crossed.push({ place: end.place, used: [...end.used, loan] });
                if (uses) use(state, loan, end.place[0], id);
                return loan.entries.map(entry => ({ place: entry.place, used: [...end.used, loan, ...entry.through.map(link => link.loan)],
                    links: [...end.links, { cell: end.place, loan }, ...entry.through] }));
            });
        }
        return { ends, crossed };
    }
    const cellsIn = (state, place) => loans(state).filter(({ cell }) => part(cell, place));
    function visit(state, place, changes, id, looks = true) {
        const found = reach(state, place, id);
        if (looks) for (const end of found.ends) for (const { loan } of cellsIn(state, end.place)) use(state, loan, end.place[0], id);
        for (const { place, used } of found.crossed) touch(state, place, changes, used, id, false);
        for (const { place, used } of found.ends) touch(state, place, changes, used, id);
        return found.ends;
    }
    // The loans of a value, by their positions. A union of several places.
    function read(state, ends, paths) {
        return paths.map(path => {
            const all = ends.map(end => state.at([...end.place, ...path])).filter(loan => loan !== null);
            return all.length === 0 ? null : merge(state, all);
        });
    }
    function merge(state, all) {
        const loan = { entries: all.flatMap(({ entries }) => entries), root: all[0].root }, dead = all.filter(other => state.dead.has(other)).map(other => state.dead.get(other));
        if (dead.length !== 0) state.dead.set(loan, Math.max(...dead));
        return loan;
    }
    function store(state, place, path, loan, links = []) {
        const cell = [...place, ...path];
        if (loan === null) { state.cells.set(key(cell), null); return; }
        // The value that was in the place before is gone, so nothing depends on it.
        const gone = link => links.includes(link.loan) || overlap(link.cell, place);
        const next = { entries: loan.entries.map(entry => ({ ...entry, through: entry.through.filter(link => !gone(link)) })), root: place[0] };
        if (state.dead.has(loan)) state.dead.set(next, state.dead.get(loan));
        state.cells.set(key(cell), next);
    }
    // Loans are values here: a changed copy must not be seen on another path.
    function copyOf(state) {
        const made = new Map(), next = new State(state);
        const copy = loan => {
            if (loan === null) return null;
            if (made.has(loan)) return made.get(loan);
            const other = { entries: [], root: loan.root };
            made.set(loan, other);
            other.entries = loan.entries.map(entry => ({ ...entry, through: entry.through.map(link => ({ cell: link.cell, loan: copy(link.loan) })) }));
            return other;
        };
        for (const [name, loan] of state.cells) next.cells.set(name, copy(loan));
        next.dead = new Map([...state.dead].map(([loan, id]) => [copy(loan), id]));
        return next;
    }

    function taken(state, slot, id) {
        const cells = inside(slot).map(path => [slot, ...path]);
        for (const cell of cells) use(state, state.at(cell), slot, id);
        return cells.map(cell => state.at(cell));
    }
    const drop = (state, slot) => { for (const path of inside(slot)) state.cells.set(key([slot, ...path]), null); };

    function origins(state, row, ends, loans, paths) {
        const returned = slots[list(row.to)[0]].kind === "result";
        ends.forEach(({ place, links }) => loans.forEach((loan, i) => {
            if (loan === null) return;
            const cell = [...place, ...paths[i]], behind = cell.includes("*");
            const known = new Set(links.map(link => link.loan));
            for (const entry of loan.entries) {
                const fits = returned ? starts(entry.place, [0, "*"])
                    : behind ? part(entry.place, [...cell, "*"]) && entry.through.every(link => given(link.cell[0]) || known.has(link.loan))
                        : !overlap(entry.place, place) && (links.length !== 0 || !entry.through.some(link => overlap(link.cell, place)));
                if (!fits) throw new Bad([{ origin: filler(state, row.value), at: row.id }]);
            }
        }));
    }
    const list = place => typeof place === "number" ? [place] : place;

    const act = {
        set: () => {},
        copy: (state, row) => { visit(state, list(row.from), false, row.id); return []; },
        move: (state, row) => {
            const ends = visit(state, list(row.from), true, row.id), result = read(state, ends, inside(row.to));
            for (const end of ends) for (const path of inside(row.to)) state.cells.set(key([...end.place, ...path]), null);
            return result;
        },
        lend: (state, row) => {
            const changes = row.access === "mut", ends = visit(state, list(row.from), changes, row.id);
            return [{ entries: ends.map(({ place, links }) => ({ place, changes, through: links })), root: row.to }];
        },
        pin: (state, row) => [{ entries: reach(state, list(row.from), row.id, false).ends.map(({ place, links }) => ({ place, changes: false, pin: true, through: links })), root: row.to }],
        unpin: (state, row) => {
            const loan = state.at([row.from]), kills = loan && state.dead.get(loan);
            drop(state, row.from);
            if (loan && kills !== undefined && !loan.entries.some(entry => entry.through.some(link => state.dead.get(link.loan) === kills))) {
                throw new Bad([{ kills, use: String(filler(state, row.from)), root: row.from }]);
            }
            return null;
        },
        write: (state, row) => {
            const loans = taken(state, row.value, row.id), to = list(row.to), { type, content } = typeAt(to);
            // The new value is not one of the loans that end with the old one.
            drop(state, row.value);
            const paths = content === "owned" ? positions(type) : [[]];
            const found = reach(state, to, row.id);
            if (loanTypes[type].duty === "release" && content === "owned") {
                for (const end of found.ends) for (const path of paths) use(state, state.at([...end.place, ...path]), end.place[0], row.id);
            }
            const ends = visit(state, to, true, row.id, false);
            const where = targets.get(row.id) ?? targets.set(row.id, new Set()).get(row.id);
            if (paths.length !== 0) where.add(ends.map(end => key(end.place)).sort().join("|"));
            origins(state, row, ends, loans, paths);
            for (const { place, links } of ends) paths.forEach((path, i) => store(state, place, path, loans[i], links.map(link => link.loan)));
            return null;
        },
        call: (state, row) => {
            const all = row.inputs.map(slot => taken(state, slot, row.id));
            const result = row.to == null ? [] : inside(row.to).map(() => []);
            for (const [to, input, source, access] of row.to == null ? [] : promises[row.instance] ?? []) {
                const slot = row.inputs[input], loan = (slots[slot].content ?? "owned") === "owned";
                const entries = (from, links) => from.entries.map(entry => ({ place: entry.place, changes: entry.changes && access === "mut", through: [...entry.through, ...links] }));
                if (loan) {
                    const from = all[input][source];
                    if (from) result[to ?? 0].push(...entries(from, []));
                } else if (source === null) result[to ?? 0].push(...entries(all[input][0], []));
                else for (const entry of all[input][0].entries) {
                    const cell = [...entry.place, ...positions(slots[slot].type)[source]], from = state.at(cell);
                    if (from) result[to ?? 0].push(...entries(from, [...entry.through, { cell, loan: from }]));
                }
            }
            for (const slot of row.inputs) drop(state, slot);
            return result.map(entries => entries.length === 0 ? null : { entries, root: row.to });
        },
    };

    // The slots of a scope end one after the other.
    function leave(state, scope, id, site) {
        const own = slots.map((_, slot) => slot).filter(slot => scopeOf(slot) === scope);
        const last = slot => state.fills.findLastIndex(([other]) => other === slot);
        const order = [...own.filter(slot => !isNamed(slot)).sort((a, b) => last(b) - last(a)), ...own.filter(isNamed).reverse()];
        for (const slot of order) {
            if (slot === site.result) continue;
            if ((slots[slot].content ?? "owned") === "owned" && loanTypes[slots[slot].type].duty === "release") {
                for (const path of inside(slot)) {
                    const loan = state.at([slot, ...path]);
                    if (loan === null) continue;
                    const dead = [...needs(state, loan)].filter(other => state.dead.has(other));
                    if (dead.length !== 0) throw new Bad(dead.map(other => ({ kills: state.dead.get(other), use: site.label, root: other.root })));
                }
            }
            drop(state, slot);
            // What was made through the loan in a temporary does not need the temporary.
            touch(state, [slot], true, [], id, isNamed(slot) || (slots[slot].content ?? "owned") === "owned");
        }
    }

    // The value of a return has waited for a finalizer. What it depends on has to be there still.
    function waited(state, result) {
        for (const path of inside(result)) {
            const loan = state.at([result, ...path]);
            if (loan === null) continue;
            const dead = [...needs(state, loan)].filter(other => state.dead.has(other)).map(other => state.dead.get(other));
            if (dead.length !== 0) throw new Bad(dead.map(kills => ({ kills, use: String(kills), root: result })));
        }
    }
    // Goes outwards until the edge arrives or waits, or leaves the body.
    function depart(state, scopes, row) {
        const open = [...scopes], result = row.kind === "return" ? returned(body, row) : null, site = { label: String(row.id), result };
        for (let item = open.pop(); item; item = open.pop()) {
            if (item.mark !== undefined) {
                leave(state, item.mark, row.id, site);
                // The result can come from a local loan. It needs only what that loan refers to.
                if (result !== null) for (const path of inside(result)) for (const loan of needs(state, state.at([result, ...path]))) if (state.dead.get(loan) === row.id) state.dead.delete(loan);
            }
            else if (item.loop !== undefined) { if (row.kind === "break" && item.loop === row.mark) return item.exit(state); }
            else if (item.part === "finalizer") {
                if (item.returned === null) continue;
                waited(state, item.returned);
                drop(state, item.returned);
            } else if (row.kind === "throw" && item.part === "body" && item.region.handler) {
                return run(item.region.handler, state, [...open, { ...item, part: "handler" }], item.normal);
            } else if (item.region.finalizer) {
                const outside = [...open];
                return run(item.region.finalizer, state, [...open, { ...item, part: "finalizer", returned: result }], state => depart(state, outside, row));
            }
        }
        if (result !== null) waited(state, result);
        leave(state, 0, row.id, site);
    }

    // Runs a list of operations. Each state that comes to the end goes on with `next`. A finding ends only its own path.
    function run(rows, state, scopes, next) {
        if ((paths += 1) > most * 40) throw new TooManyPaths();
        try {
            if (rows.length === 0) next(state);
            else step(rows[0], state, scopes, state => run(rows.slice(1), state, scopes, next));
        } catch (error) {
            if (!(error instanceof Bad)) throw error;
            finds.add(error.finds);
        }
    }
    function step(row, state, scopes, after) {
        if (row.kind === "choose") {
            for (const block of [row.yes, row.no]) run(block, copyOf(state), scopes, after);
        } else if (row.kind === "scope") {
            run(row.body, state, [...scopes, { mark: row.mark }], state => {
                leave(state, row.mark, row.id, { label: "}" + row.id });
                after(state);
            });
        } else if (row.kind === "loop") {
            const round = count => state => {
                if (count === 3) return;
                run(row.body, state, [...scopes, { loop: row.mark, exit: after }], round(count + 1));
            };
            round(0)(state);
        } else if (row.kind === "protect") {
            const item = { region: row, part: "body" };
            item.normal = row.finalizer ? state => run(row.finalizer, state, [...scopes, { ...item, part: "finalizer", returned: null }], after) : after;
            run(row.body, state, [...scopes, item], item.normal);
        } else if (["break", "return", "throw"].includes(row.kind)) {
            if (row.kind === "throw") taken(state, row.error, row.id);
            depart(state, scopes, row);
        } else {
            const loans = act[row.kind](state, row);
            if (row.kind !== "write" && row.to != null) {
                inside(row.to).forEach((path, i) => {
                    const loan = loans?.[i] ?? null;
                    if (loan !== null) loan.root = row.to;
                    state.cells.set(key([row.to, ...path]), loan);
                });
            }
            if (row.to != null && list(row.to).length === 1) state.fills.push([list(row.to)[0], row.id]);
            after(state);
        }
    }
    run(body.operations, new State(), [], () => { throw new Error("The body goes past its end"); });
    return { finds: [...finds], ambiguous: [...targets.values()].some(places => places.size > 1 || [...places].some(place => place.includes("|"))) };
}
