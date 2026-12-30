import { returned } from "./bodies.mjs";
import { loanTypes, promises } from "./loan-bodies.mjs";

// A second way to find what is wrong with the loans of a body.
export class TooManyPaths extends Error {}

const key = place => place.join(".");
// `#1` is element 1, and `@4` the one at the index in slot 4, which can be every element.
const isElement = step => typeof step === "string" && /^[#@]/.test(step);
const meets = (one, other) =>
    one === other || (isElement(one) && isElement(other) && (one[0] === "@" || other[0] === "@"));
const starts = (long, short) => short.length <= long.length && short.every((step, i) => meets(step, long[i]));
// Storage behind a loan of the caller is not a part of the place that holds the loan.
const part = (long, short) => {
    const [all, first] = plain(long, short);
    return starts(all, first) && !all.slice(first.length).includes("*");
};
// A half of a split is `/run:side`. It can be every part of the whole, except that of its sister from the same run.
const isHalf = step => typeof step === "string" && step[0] === "/";
// Both places without the halves. Behind the last half that they share, an element of a half can be every element of the whole.
function plain(...both) {
    let shared = 0;
    while (shared < Math.min(...both.map(place => place.length)) && both[0][shared] === both[1][shared]) {
        shared += 1;
    }
    const steps = place =>
        place.map((step, i) => (isElement(step) && place.slice(shared, i).some(isHalf) ? "@" : step));
    return both.map(place => steps(place).filter(step => !isHalf(step)));
}
const sister = step => step.slice(0, -1) + (step.at(-1) === "0" ? "1" : "0");
const apart = (one, other) => one.some(step => isHalf(step) && other.includes(sister(step)));
// The place is the other one or something in it.
const within = (long, short) => !apart(long, short) && part(long, short);
const overlap = (one, other) => !apart(one, other) && (part(one, other) || part(other, one));

const scopeOf = (slots, slot) => slots[slot].scope ?? 0;
const isNamed = (slots, slot) => !["temporary", "loan", "result", "pending"].includes(slots[slot].kind);
const isGiven = (slots, slot) => slots[slot].kind === "input";
const positions = (type, path = []) =>
    loanTypes[type].fields.flatMap(([field, content], i) =>
        content === "owned" ? positions(field, [...path, i]) : [[...path, i]],
    );
const inside = (slots, slot) => ((slots[slot].content ?? "owned") === "owned" ? positions(slots[slot].type) : [[]]);
const list = place => (typeof place === "number" ? [place] : place);
const filler = (state, slot) => state.fills.findLast(([other]) => other === slot)?.[1] ?? -1;

// Which loan is in the cell, by the types.
function typeAt(slots, [slot, ...steps]) {
    let type = slots[slot].type,
        content = slots[slot].content ?? "owned";
    for (const step of steps) {
        if (isHalf(step)) {
            continue;
        }
        if (step === "*") {
            content = "owned";
        } else {
            [type, content] = loanTypes[type].fields[isElement(step) ? 0 : step];
        }
    }
    return { type, content };
}

class State {
    constructor(slots, from) {
        this.slots = slots;
        this.cells = new Map(from?.cells);
        this.dead = new Map(from?.dead);
        this.trace = from?.trace ? [...from.trace] : null;
        this.fills = from ? [...from.fills] : [];
    }
    // The loan in a cell. What the caller has put there is made when somebody looks at it.
    at(place) {
        const name = key(place);
        if (!this.cells.has(name)) {
            const from = typeAt(this.slots, place);
            this.cells.set(
                name,
                isGiven(this.slots, place[0]) && from
                    ? {
                          entries: [{ place: [...place, "*"], changes: from.content === "mut", through: [] }],
                          root: place[0],
                      }
                    : null,
            );
        }
        return this.cells.get(name);
    }
}

class Bad extends Error {
    constructor(finds) {
        super();
        this.finds = finds;
    }
}

// All loans of the state with their cells.
const loans = state =>
    [...state.cells]
        .filter(([, loan]) => loan !== null)
        .map(([name, loan]) => ({
            cell: name.split(".").map(step => (step === "*" || isHalf(step) || isElement(step) ? step : Number(step))),
            loan,
        }));

function touch(state, place, { changes, whole = true, since = null }, used, id) {
    for (const { cell, loan } of loans(state)) {
        if (used.includes(loan) || state.dead.has(loan) || (loan.waits && !changes)) {
            continue;
        }
        // A held place breaks if it is changed as a whole or with something around it.
        const hit = loan.entries.some(entry =>
            entry.pin
                ? changes &&
                  whole &&
                  (within(entry.place, place) || entry.through.some(link => overlap(link.cell, place)))
                : (changes || entry.changes) &&
                  (overlap(entry.place, place) || (whole && entry.through.some(link => overlap(link.cell, place)))),
        );
        if (hit) {
            state.dead.set(loan, since === null || filler(state, cell[0]) > since ? id : since);
        }
    }
}
// A pin looks for its place: a loan for change of it, of what is around it or of a loan on the way does not allow that.
function look(state, place, used, id) {
    for (const { loan } of loans(state)) {
        if (used.includes(loan) || state.dead.has(loan) || loan.waits) {
            continue;
        }
        if (loan.entries.some(entry => entry.changes && within(place, entry.place))) {
            state.dead.set(loan, id);
        }
    }
}
// The call has the loan, so it can change what it refers to, and what the loans for change in there refer to.
function hidden(state, loan, id, seen = new Set()) {
    if (loan === null || seen.has(loan)) {
        return;
    }
    seen.add(loan);
    for (const { place, changes } of loan.entries) {
        if (!changes) {
            continue;
        }
        for (const { loan: pin } of loans(state)) {
            for (const entry of pin.entries) {
                // What has broken it before is a finding of its own.
                if (
                    entry.pin &&
                    !state.dead.has(pin) &&
                    (within(entry.place, place) || entry.through.some(link => within(link.cell, place)))
                ) {
                    throw new Bad([{ kills: pin.made, use: String(id) }]);
                }
            }
        }
        for (const { loan } of cellsIn(state, place)) {
            hidden(state, loan, id, seen);
        }
    }
}
// Everything that has to live for a use of the loan.
function needs(state, loan, seen = new Set()) {
    if (loan === null || seen.has(loan)) {
        return seen;
    }
    seen.add(loan);
    for (const entry of loan.entries) {
        for (const link of entry.through) {
            needs(state, link.loan, seen);
        }
        for (const other of loans(state)) {
            if (part(other.cell, entry.place)) {
                needs(state, other.loan, seen);
            }
        }
    }
    return seen;
}
function use(state, loan, user, id) {
    if (loan === null) {
        return;
    }
    const dead = [...needs(state, loan)].filter(other => state.dead.has(other));
    if (dead.length === 0) {
        return;
    }
    const since = isNamed(state.slots, user) ? -1 : filler(state, user);
    const fresh = dead.filter(other => state.dead.get(other) > since);
    if (fresh.length === 0) {
        return;
    }
    throw new Bad(
        fresh.map(other => ({
            kills: state.dead.get(other),
            use: String(isNamed(state.slots, user) ? id : since),
            root: other.root,
        })),
    );
}

// Reading a read loan copies the backing. Exclusive rights and pins still depend on the cell.
function backing(entry, cell, loan) {
    return entry.changes || entry.pin ? [{ cell, loan }, ...entry.through] : entry.through;
}

// The places that a path of steps comes to, each with the loans on the way.
function reach(state, place, id) {
    let ends = [{ place: [place[0]], used: [], links: [] }];
    const crossed = [];
    for (const step of place.slice(1)) {
        if (step !== "*") {
            ends = ends.map(end => ({ ...end, place: [...end.place, step] }));
        } else {
            ends = ends.flatMap(end => {
                const loan = state.at(end.place);
                if (loan === null) {
                    return [];
                }
                crossed.push({ place: end.place, used: [...end.used, loan] });
                use(state, loan, end.place[0], id);
                return loan.entries.map(entry => ({
                    place: entry.place,
                    used: [...end.used, loan, ...entry.through.map(link => link.loan)],
                    links: [...end.links, ...backing(entry, end.place, loan)],
                }));
            });
        }
    }
    return { ends, crossed };
}
const cellsIn = (state, place) => loans(state).filter(({ cell }) => part(cell, place));
function visit(state, place, changes, id, looks = true) {
    const found = reach(state, place, id);
    if (looks) {
        for (const end of found.ends) {
            for (const { loan } of cellsIn(state, end.place)) {
                use(state, loan, end.place[0], id);
            }
        }
    }
    for (const { place, used } of found.crossed) {
        touch(state, place, { changes, whole: false }, used, id);
    }
    for (const { place, used } of found.ends) {
        touch(state, place, { changes }, used, id);
    }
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
    const loan = { entries: all.flatMap(({ entries }) => entries), root: all[0].root },
        dead = all.filter(other => state.dead.has(other)).map(other => state.dead.get(other));
    if (dead.length !== 0) {
        state.dead.set(loan, Math.max(...dead));
    }
    return loan;
}
function store(state, place, path, loan, links = []) {
    const cell = [...place, ...path];
    if (loan === null) {
        state.cells.set(key(cell), null);
        return;
    }
    // The value that was in the place before is gone, so nothing depends on it.
    const gone = link => links.includes(link.loan) || overlap(link.cell, place);
    const next = {
        entries: loan.entries.map(entry => ({ ...entry, through: entry.through.filter(link => !gone(link)) })),
        root: place[0],
    };
    if (state.dead.has(loan)) {
        state.dead.set(next, state.dead.get(loan));
    }
    state.cells.set(key(cell), next);
}
// Loans are values here: a changed copy must not be seen on another path.
function copyOf(state) {
    const made = new Map(),
        next = new State(state.slots, state);
    const copy = loan => {
        if (loan === null) {
            return null;
        }
        if (made.has(loan)) {
            return made.get(loan);
        }
        const other = { entries: [], root: loan.root, made: loan.made, waits: loan.waits };
        made.set(loan, other);
        other.entries = loan.entries.map(entry => ({
            ...entry,
            through: entry.through.map(link => ({ cell: link.cell, loan: copy(link.loan) })),
        }));
        return other;
    };
    for (const [name, loan] of state.cells) {
        next.cells.set(name, copy(loan));
    }
    next.dead = new Map([...state.dead].map(([loan, id]) => [copy(loan), id]));
    return next;
}

function taken(state, slot, id) {
    const cells = inside(state.slots, slot).map(path => [slot, ...path]);
    for (const cell of cells) {
        use(state, state.at(cell), slot, id);
    }
    return cells.map(cell => state.at(cell));
}
// A loan for change that `lend` has made counts as one for reading until an operation takes it. The loans begin in the order
// of the inputs, and each one must leave the others alive.
function begin(state, all, id) {
    for (const slot of all) {
        const loan = (state.slots[slot].content ?? "owned") === "owned" ? null : state.at([slot]);
        if (!loan?.waits) {
            continue;
        }
        const since = filler(state, slot);
        loan.waits = false;
        for (const { place, through } of loan.entries) {
            const used = [loan, ...through.map(link => link.loan)];
            for (const { cell } of through) {
                touch(state, cell, { changes: true, whole: false, since }, used, id);
            }
            touch(state, place, { changes: true, since }, used, id);
        }
        for (const other of all) {
            if (other === slot) {
                continue;
            }
            for (const path of inside(state.slots, other)) {
                const dead = [...needs(state, state.at([other, ...path]))].filter(one => state.dead.get(one) >= since);
                if (dead.length !== 0) {
                    throw new Bad(
                        dead.map(one => ({
                            kills: Math.max(since, filler(state, other)),
                            use: String(filler(state, other)),
                            root: one.root,
                        })),
                    );
                }
            }
        }
    }
}
const drop = (state, slot) => {
    for (const path of inside(state.slots, slot)) {
        state.cells.set(key([slot, ...path]), null);
    }
};

// A mutable reborrow lasts only for the borrow of its holder. It cannot
// be installed back into that caller's storage, even through another field.
function container(path) {
    const last = path.lastIndexOf("*");
    return last < 0 ? null : key(path.slice(0, last + 1));
}

function origins(state, row, ends, loans, paths) {
    const returned = state.slots[list(row.to)[0]].kind === "result";
    let internal = false;
    ends.forEach(({ place, links }) =>
        loans.forEach((loan, i) => {
            if (loan === null) {
                return;
            }
            const cell = [...place, ...paths[i]],
                behind = cell.includes("*");
            const known = new Set(links.map(link => link.loan));
            const destination = container(place);
            for (const entry of loan.entries) {
                const borrowedHere =
                    destination !== null &&
                    (container(entry.place) === destination ||
                        entry.through.some(link => container(link.cell) === destination));
                const fits = returned
                    ? starts(entry.place, [0, "*"])
                    : behind
                      ? !borrowedHere &&
                        part(entry.place, [...cell, "*"]) &&
                        entry.through.every(link => isGiven(state.slots, link.cell[0]) || known.has(link.loan))
                      : !overlap(entry.place, place) &&
                        (links.length !== 0 || !entry.through.some(link => overlap(link.cell, place)));
                if (!fits) {
                    const parents = links.map(link => link.cell[0]).filter(slot => isNamed(state.slots, slot));
                    throw new Bad([{ origin: filler(state, row.value), at: row.id, parents }]);
                }
                // A different part survives the write, but would move with its holder (rule 83).
                if (!behind && !entry.place.includes("*") && entry.place[0] === place[0]) {
                    internal = true;
                }
            }
        }),
    );
    if (internal) {
        throw new Bad([{ sibling: row.id }]);
    }
}

const actions = {
    set: (state, row) => {
        if (Array.isArray(row.to)) {
            visit(state, row.to, true, row.id);
        }
        return null;
    },
    copy: (state, row) => {
        visit(state, list(row.from), false, row.id);
        return [];
    },
    move: (state, row) => {
        const ends = visit(state, list(row.from), true, row.id),
            result = read(state, ends, inside(state.slots, row.to));
        for (const end of ends) {
            for (const path of inside(state.slots, row.to)) {
                state.cells.set(key([...end.place, ...path]), null);
            }
        }
        return result;
    },
    lend: (state, row) => {
        const changes = row.access === "mut",
            ends = visit(state, list(row.from), false, row.id);
        return [
            {
                waits: changes,
                entries: ends.map(({ place, links }) => ({ place, changes, through: links })),
                root: row.to,
            },
        ];
    },
    pin: (state, row, context) => {
        const { ends, crossed } = reach(state, list(row.from), row.id);
        if (context.ruled) {
            for (const { place, used } of [...crossed, ...ends]) {
                look(state, place, used, row.id);
            }
        }
        return [
            {
                entries: ends.map(({ place, links }) => ({ place, changes: false, pin: true, through: links })),
                root: row.to,
                made: row.id,
            },
        ];
    },
    unpin: (state, row) => {
        const loan = state.at([row.from]),
            kills = loan && state.dead.get(loan);
        drop(state, row.from);
        if (
            loan &&
            kills !== undefined &&
            !loan.entries.some(entry => entry.through.some(link => state.dead.get(link.loan) === kills))
        ) {
            throw new Bad([{ kills, use: String(filler(state, row.from)), root: row.from }]);
        }
        return null;
    },
    write: (state, row, context) => {
        const loans = taken(state, row.value, row.id);
        begin(state, [row.value], row.id);
        const to = list(row.to),
            { type, content } = typeAt(state.slots, to);
        // The new value is not one of the loans that end with the old one.
        drop(state, row.value);
        const paths = content === "owned" ? positions(type) : [[]];
        const found = reach(state, to, row.id);
        if (loanTypes[type].duty === "release" && content === "owned") {
            for (const end of found.ends) {
                for (const path of paths) {
                    use(state, state.at([...end.place, ...path]), end.place[0], row.id);
                }
            }
        }
        const ends = visit(state, to, true, row.id, false);
        const where = context.targets.get(row.id) ?? context.targets.set(row.id, new Set()).get(row.id);
        if (paths.length !== 0) {
            where.add(
                ends
                    .map(end => key(end.place))
                    .sort()
                    .join("|"),
            );
        }
        origins(state, row, ends, loans, paths);
        for (const { place, links } of ends) {
            paths.forEach((path, i) =>
                store(
                    state,
                    place,
                    path,
                    loans[i],
                    links.map(link => link.loan),
                ),
            );
        }
        return null;
    },
    call: (state, row) => {
        const all = row.inputs.map(slot => taken(state, slot, row.id));
        begin(state, row.inputs, row.id);
        for (const loan of all.flat()) {
            hidden(state, loan, row.id);
        }
        const result = row.to == null ? [] : inside(state.slots, row.to).map(() => []);
        for (const [to, input, source, access] of row.to == null ? [] : (promises[row.instance] ?? [])) {
            const slot = row.inputs[input],
                loan = (state.slots[slot].content ?? "owned") === "owned";
            const entries = (from, links, cell) =>
                from.entries.map(entry => ({
                    place: entry.place,
                    changes: entry.changes && access === "mut",
                    through: cell ? [...links, ...backing(entry, cell, from)] : entry.through,
                }));
            if (loan) {
                const from = all[input][source];
                if (from) {
                    result[to ?? 0].push(...entries(from));
                }
            } else if (source === null) {
                result[to ?? 0].push(...entries(all[input][0]));
            } else {
                for (const entry of all[input][0].entries) {
                    const cell = [...entry.place, ...positions(state.slots[slot].type)[source]],
                        from = state.at(cell);
                    if (from) {
                        result[to ?? 0].push(...entries(from, entry.through, cell));
                    }
                }
            }
        }
        for (const slot of row.inputs) {
            drop(state, slot);
        }
        return result.map(entries => (entries.length === 0 ? null : { entries, root: row.to }));
    },
};

// Every run has halves of its own.
function split(context, state, row) {
    const [loan] = taken(state, row.from, row.id);
    begin(state, [row.from], row.id);
    const run = row.id + "-" + context.runs++;
    drop(state, row.from);
    [row.first, row.second].forEach((to, side) => {
        state.cells.set(
            key([to]),
            loan && {
                entries: loan.entries.map(entry => ({ ...entry, place: [...entry.place, "/" + run + ":" + side] })),
                root: to,
            },
        );
        state.fills.push([to, row.id]);
    });
}

// The slots of a scope end one after the other.
function leave(state, scope, id, site) {
    const own = state.slots.map((_, slot) => slot).filter(slot => scopeOf(state.slots, slot) === scope);
    const last = slot => state.fills.findLastIndex(([other]) => other === slot);
    const order = [
        ...own.filter(slot => !isNamed(state.slots, slot)).sort((a, b) => last(b) - last(a)),
        ...own.filter(slot => isNamed(state.slots, slot)).reverse(),
    ];
    for (const slot of order) {
        if (slot === site.result) {
            continue;
        }
        if (
            (state.slots[slot].content ?? "owned") === "owned" &&
            loanTypes[state.slots[slot].type].duty === "release"
        ) {
            for (const path of inside(state.slots, slot)) {
                const loan = state.at([slot, ...path]);
                if (loan === null) {
                    continue;
                }
                const dead = [...needs(state, loan)].filter(other => state.dead.has(other));
                if (dead.length !== 0) {
                    throw new Bad(
                        dead.map(other => ({
                            kills: state.dead.get(other),
                            use: site.label,
                            root: other.root,
                            owner: slot,
                        })),
                    );
                }
            }
        }
        drop(state, slot);
        // What was made through the loan in a temporary does not need the temporary.
        touch(
            state,
            [slot],
            { changes: true, whole: isNamed(state.slots, slot) || (state.slots[slot].content ?? "owned") === "owned" },
            [],
            id,
        );
    }
}

// The value of a return has waited for a finalizer. What it depends on has to be there still.
function waited(state, result) {
    for (const path of inside(state.slots, result)) {
        const loan = state.at([result, ...path]);
        if (loan === null) {
            continue;
        }
        const dead = [...needs(state, loan)].filter(other => state.dead.has(other)).map(other => state.dead.get(other));
        if (dead.length !== 0) {
            throw new Bad(dead.map(kills => ({ kills, use: String(kills), root: result })));
        }
    }
}
// Goes outwards until the edge arrives or waits, or leaves the body.
function depart(context, state, scopes, row) {
    const open = [...scopes],
        result = row.kind === "return" ? returned(context.body, row) : null,
        site = { label: String(row.id), result };
    for (let item = open.pop(); item; item = open.pop()) {
        if (item.mark !== undefined) {
            leave(state, item.mark, row.id, site);
            // The result can come from a local loan. It needs only what that loan refers to.
            if (result !== null) {
                for (const path of inside(state.slots, result)) {
                    for (const loan of needs(state, state.at([result, ...path]))) {
                        if (state.dead.get(loan) === row.id) {
                            state.dead.delete(loan);
                        }
                    }
                }
            }
        } else if (item.loop !== undefined) {
            if (row.kind === "break" && item.loop === row.mark) {
                return item.exit(state);
            }
        } else if (item.part === "finalizer") {
            if (item.returned === null) {
                continue;
            }
            waited(state, item.returned);
            drop(state, item.returned);
        } else if (row.kind === "throw" && item.part === "body" && item.region.handler) {
            return run(context, item.region.handler, state, [...open, { ...item, part: "handler" }], item.normal);
        } else if (item.region.finalizer) {
            const outside = [...open];
            return run(
                context,
                item.region.finalizer,
                state,
                [...open, { ...item, part: "finalizer", returned: result }],
                state => depart(context, state, outside, row),
            );
        }
    }
    if (result !== null) {
        waited(state, result);
    }
    leave(state, 0, row.id, site);
}

// Runs a list of operations. Each state that comes to the end goes on with `next`. A finding ends only its own path.
function run(context, rows, state, scopes, next) {
    if ((context.paths += 1) > context.most * 40) {
        throw new TooManyPaths();
    }
    try {
        if (rows.length === 0) {
            next(state);
        } else {
            step(context, rows[0], state, scopes, state => run(context, rows.slice(1), state, scopes, next));
        }
    } catch (error) {
        if (!(error instanceof Bad)) {
            throw error;
        }
        context.finds.push({ causes: error.finds, fills: state.fills });
    }
}
function step(context, row, state, scopes, after) {
    if (context.observe) {
        // A write to one field can remove a dead loan. Keep its earlier
        // invalidation until this whole installation has been replaced.
        const broken = loans(state)
            .filter(({ cell, loan }) => typeof cell[1] === "number" && state.dead.has(loan))
            .map(({ cell, loan }) => ({ root: cell[0], field: cell[1], at: state.dead.get(loan) }));
        state.trace.push({ row, broken });
        const place = Array.isArray(row.from) ? row.from : row.to;
        if (Array.isArray(place)) {
            const [root] = place;
            const installed = state.trace.findLastIndex(
                ({ row: op }) => op.to != null && key(list(op.to)) === key([root]),
            );
            const history = state.trace.slice(installed + 1);
            if (history.length) {
                context.observe(place, history);
            }
        }
    }
    if (row.kind === "choose") {
        for (const block of [row.yes, row.no]) {
            run(context, block, copyOf(state), scopes, after);
        }
    } else if (row.kind === "scope") {
        run(context, row.body, state, [...scopes, { mark: row.mark }], state => {
            leave(state, row.mark, row.id, { label: "}" + row.id });
            after(state);
        });
    } else if (row.kind === "loop") {
        const round = count => state => {
            if (count === 3) {
                return;
            }
            run(context, row.body, state, [...scopes, { loop: row.mark, exit: after }], round(count + 1));
        };
        round(0)(state);
    } else if (row.kind === "protect") {
        const item = { region: row, part: "body" };
        item.normal = row.finalizer
            ? state =>
                  run(context, row.finalizer, state, [...scopes, { ...item, part: "finalizer", returned: null }], after)
            : after;
        run(context, row.body, state, [...scopes, item], item.normal);
    } else if (row.kind === "split") {
        split(context, state, row);
        after(state);
    } else if (["break", "return", "throw"].includes(row.kind)) {
        if (row.kind === "throw") {
            taken(state, row.error, row.id);
            begin(state, [row.error], row.id);
        }
        depart(context, state, scopes, row);
    } else {
        const loans = actions[row.kind](state, row, context);
        if (row.kind !== "write" && row.to != null && !Array.isArray(row.to)) {
            inside(state.slots, row.to).forEach((path, i) => {
                const loan = loans?.[i] ?? null;
                if (loan !== null) {
                    loan.root = row.to;
                }
                state.cells.set(key([row.to, ...path]), loan);
            });
        }
        if (row.to != null && list(row.to).length === 1) {
            state.fills.push([list(row.to)[0], row.id]);
        }
        after(state);
    }
}

// Runs every path. A loan is an object that knows what it depends on, through which loans it was made, and where these were.
// An access kills the loans that do not allow it, and the first use of a dead loan ends the path. The answer has the code and
// the place of these first findings, and whether some write came to different places on different paths.
// A call can change everything that it gets a loan for change of, and nobody sees it: that must not be a held place. `ruled` asks
// for more: a pin reads its place, and that ends such loans at once, also if no call uses them inside.
export function lendings(body, most = 4000, ruled = false, observe = null) {
    const { slots } = body,
        finds = [],
        targets = new Map();
    const context = { body, finds, targets, most, ruled, observe, paths: 0, runs: 0 };
    const initial = new State(slots);
    if (observe) {
        initial.trace = [];
    }
    run(context, body.operations, initial, [], () => {
        throw new Error("The body goes past its end");
    });
    return {
        finds: finds.map(row => row.causes),
        paths: finds,
        ambiguous: [...targets.values()].some(
            places => places.size > 1 || [...places].some(place => place.includes("|")),
        ),
    };
}
