// Random bodies with loans.
const int = 0,
    pair = 1,
    editor = 2,
    view = 3,
    guard = 4,
    outer = 5,
    numbers = 8,
    keeper = 13;

// A field is [type, content].
export const loanTypes = [
    { duty: "nothing", fields: [] },
    {
        duty: "plain",
        fields: [
            [int, "owned"],
            [int, "owned"],
        ],
    },
    { duty: "plain", fields: [[int, "mut"]] },
    {
        duty: "plain",
        fields: [
            [int, "read"],
            [int, "read"],
        ],
    },
    { duty: "release", fields: [[int, "mut"]] },
    {
        duty: "plain",
        fields: [
            [editor, "owned"],
            [int, "owned"],
        ],
    },
    { duty: "release", fields: [[int, "owned"]] },
    { duty: "plain", array: true, fields: [[int, "read"]] },
    { duty: "plain", array: true, fields: [[int, "owned"]] },
    { duty: "plain", array: true, fields: [[editor, "owned"]] },
    // A union, and a class with shared objects. No random body has one.
    { duty: "plain", array: true, fields: [] },
    { duty: "plain", trait: "reference", fields: [[editor, "owned"]] },
    // Two editors.
    {
        duty: "plain",
        fields: [
            [editor, "owned"],
            [editor, "owned"],
        ],
    },
    // An object that keeps a part of an array.
    { duty: "plain", fields: [[numbers, "mut"]] },
    // A closure has one opaque position containing the loans of its captures.
    { duty: "release", array: true, trait: "conceals", fields: [[editor, "owned"]] },
];

// What the signature of each instance says: [result, input, source, access]. Instance 0 takes everything and lends nothing.
export const promises = {
    1: [[0, 0, null, "mut"]],
    2: [
        [0, 0, null, "read"],
        [1, 1, null, "read"],
    ],
    3: [[0, 0, null, "mut"]],
    4: [[0, 0, null, "mut"]],
    5: [
        [0, 0, 0, "read"],
        [0, 0, 1, "read"],
    ],
    6: [
        [0, 0, null, "mut"],
        [0, 1, null, "mut"],
    ],
    7: [[0, 0, 0, "mut"]],
    8: [[0, 0, 0, "mut"]],
    // The body itself, if it returns a loan.
    9: [[0, 0, null, "mut"]],
    10: [[0, 0, null, "mut"]],
    // Takes the object and gives what it keeps.
    11: [[0, 0, 0, "mut"]],
};
const signatures = {
    1: { inputs: [[int, "mut"]], result: [editor, "owned"] },
    2: {
        inputs: [
            [int, "read"],
            [int, "read"],
        ],
        result: [view, "owned"],
    },
    3: { inputs: [[int, "mut"]], result: [guard, "owned"] },
    4: { inputs: [[pair, "mut"]], result: [int, "mut"] },
    5: { inputs: [[view, "read"]], result: [int, "read"] },
    6: {
        inputs: [
            [int, "mut"],
            [int, "mut"],
        ],
        result: [int, "mut"],
    },
    7: { inputs: [[editor, "owned"]], result: [int, "mut"] },
    8: { inputs: [[editor, "owned"]], result: [outer, "owned"] },
    10: { inputs: [[numbers, "mut"]], result: [keeper, "owned"] },
    11: { inputs: [[keeper, "owned"]], result: [numbers, "mut"] },
};

export function describeLoans(client) {
    const types = client.createTypes();
    for (const { duty, array = false, trait = "", fields } of loanTypes) {
        client.addType(types, duty, array, trait);
        for (const [type, content] of fields) {
            client.addField(types, type, content);
        }
    }
    for (const [instance, rows] of Object.entries(promises)) {
        for (const row of rows) {
            client.addPromise(types, Number(instance), client.originPromise(...row));
        }
    }
    return types;
}

const key = place => place.join(".");
const same = (one, other) => one[0] === other[0] && one[1] === other[1];

function addLoanSlot(context, kind, type, content, scope) {
    return (
        context.slots.push({
            kind: kind === "temporary" && content !== "owned" ? "loan" : kind,
            type,
            content,
            scope,
        }) - 1
    );
}

function loanKinds(splitting) {
    const kinds = [
        [int, "owned"],
        [pair, "owned"],
        [editor, "owned"],
        [view, "owned"],
        [guard, "owned"],
        [outer, "owned"],
        [int, "mut"],
        [int, "read"],
        [pair, "mut"],
        [editor, "mut"],
        [view, "read"],
    ];
    if (splitting) {
        kinds.push([numbers, "owned"], [numbers, "mut"], [keeper, "owned"], [keeper, "owned"]);
    }
    return kinds;
}

// Everything that a named slot leads to, with what it is and whether it can be changed.
function places(context, view) {
    const { slots } = context;
    const found = [];
    const visit = (place, [type, content], changes) => {
        found.push({ place, is: [type, content], changes });
        const inside = content === "owned" ? place : [...place, "*"],
            can = content === "owned" ? changes : content === "mut" && changes;
        if (content !== "owned") {
            found.push({ place: inside, is: [type, "owned"], changes: can });
        }
        if (!loanTypes[type].array) {
            loanTypes[type].fields.forEach((field, position) => visit([...inside, position], field, can));
        }
    };
    for (const slot of view.names) {
        visit([slot], [slots[slot].type, slots[slot].content ?? "owned"], true);
    }
    return found;
}

function lent(context, into, view, [type, content]) {
    const { pick } = context;
    const from = places(context, view).filter(
        row => row.is[1] === "owned" && row.is[0] === type && (content === "read" || row.changes),
    );
    if (from.length === 0) {
        return null;
    }
    const to = addLoanSlot(context, "temporary", type, content, view.scope);
    into.push({ kind: "lend", to, from: pick(from).place, access: content });
    return to;
}

// A value or a loan in a temporary. Null if nothing gives one.
function makeValue(context, into, view, want, depth = 2) {
    const { slots, chance, pick } = context;
    const [type, content] = want;
    const makers = Object.keys(signatures).filter(name => same(signatures[name].result, want));
    const names = view.own.filter(slot => same([slots[slot].type, slots[slot].content ?? "owned"], want));
    if (content === "owned" && names.length !== 0 && type !== int && chance(35)) {
        const slot = pick(names),
            to = addLoanSlot(context, "temporary", type, content, view.scope);
        for (const list of [view.own, view.names]) {
            list.splice(list.indexOf(slot), 1);
        }
        into.push({ kind: "move", to, from: [slot] });
        return to;
    }
    if (depth > 0 && makers.length !== 0 && (content === "owned" || chance(40))) {
        const instance = Number(pick(makers)),
            inputs = [];
        for (const input of signatures[instance].inputs) {
            inputs.push(makeValue(context, into, view, input, depth - 1));
        }
        if (inputs.every(input => input !== null)) {
            const to = addLoanSlot(context, "temporary", type, content, view.scope);
            into.push({ kind: "call", to, instance, inputs });
            return to;
        }
        for (const input of inputs) {
            if (input !== null) {
                into.push({ kind: "call", instance: 0, inputs: [input] });
            }
        }
        return content === "owned" ? null : lent(context, into, view, want);
    }
    if (content !== "owned") {
        return lent(context, into, view, want);
    }
    if (type === int && chance(70)) {
        const from = places(context, view).filter(row => same(row.is, want));
        if (from.length !== 0) {
            const to = addLoanSlot(context, "temporary", type, content, view.scope);
            into.push({ kind: "copy", to, from: pick(from).place });
            return to;
        }
    }
    if (type !== int && type !== pair && type !== numbers) {
        return null;
    }
    const to = addLoanSlot(context, "temporary", type, content, view.scope);
    into.push(type === int ? { kind: "set", to } : { kind: "call", to, instance: 0, inputs: [] });
    return to;
}

// A loan of what an object keeps, or the loan itself. Then the object gets the second half, so that the next round has one.
function again(context, into, view, place, access) {
    const { chance } = context;
    const to = addLoanSlot(context, "temporary", numbers, access, view.scope);
    if (access === "mut" && place.length === 1 && chance(60)) {
        const object = addLoanSlot(context, "temporary", keeper, "owned", view.scope);
        into.push({ kind: "move", to: object, from: place }, { kind: "call", to, instance: 11, inputs: [object] });
        return { to, refill: place };
    }
    into.push({ kind: "lend", to, from: [...place, 0, "*"], access });
    return { to, refill: null };
}

// Both halves, each for a name, for an object, for a call or for nothing. An object can be one that is there already.
function split(context, into, view) {
    const { chance, pick, below } = context;
    const access = chance(70) ? "mut" : "read",
        kept = places(context, view).filter(row => row.is[0] === keeper && row.is[1] === "owned" && row.changes);
    const { to: from, refill } =
        kept.length !== 0 && chance(60)
            ? again(context, into, view, pick(kept).place, access)
            : { to: makeValue(context, into, view, [numbers, access]), refill: null };
    if (from === null) {
        return;
    }
    const at = addLoanSlot(context, "temporary", int, "owned", view.scope),
        halves = [0, 1].map(() => addLoanSlot(context, "temporary", numbers, access, view.scope));
    into.push({ kind: "set", to: at }, { kind: "split", from, at, first: halves[0], second: halves[1] });
    if (chance(50)) {
        halves.reverse();
    }
    if (refill !== null) {
        const object = addLoanSlot(context, "temporary", keeper, "owned", view.scope);
        into.push(
            { kind: "call", to: object, instance: 10, inputs: [halves.pop()] },
            { kind: "write", to: refill, value: object },
        );
    }
    for (const half of halves) {
        const choice = below(access === "mut" ? 5 : 3),
            objects = places(context, view).filter(row => row.is[0] === keeper && row.is[1] === "owned" && row.changes);
        if (choice === 0) {
            into.push({ kind: "call", instance: 0, inputs: [half] });
        } else if (choice === 1 || choice === 2 || (choice === 4 && objects.length === 0)) {
            const to = addLoanSlot(context, "local", numbers, access, view.scope);
            into.push({ kind: "write", to, value: half });
            view.names.push(to);
            view.own.push(to);
        } else if (choice > 2) {
            const object = addLoanSlot(context, "temporary", keeper, "owned", view.scope),
                to = choice === 4 ? pick(objects).place : addLoanSlot(context, "local", keeper, "owned", view.scope);
            into.push({ kind: "call", to: object, instance: 10, inputs: [half] }, { kind: "write", to, value: object });
            if (choice === 4) {
                continue;
            }
            view.names.push(to);
            view.own.push(to);
        }
    }
}

// A number of its own, an object with a loan of it, and an object around that one. The number lies less deep than the object
// with its loan. The result is the place of the number, from the outer object.
function chest(context, into, view) {
    const number = addLoanSlot(context, "local", int, "owned", view.scope),
        slots = [
            addLoanSlot(context, "temporary", int, "mut", view.scope),
            ...[editor, outer].map(type => addLoanSlot(context, "temporary", type, "owned", view.scope)),
        ];
    const name = addLoanSlot(context, "local", outer, "owned", view.scope);
    into.push(
        { kind: "set", to: number },
        { kind: "lend", to: slots[0], from: [number], access: "mut" },
        { kind: "call", to: slots[1], instance: 1, inputs: [slots[0]] },
        { kind: "call", to: slots[2], instance: 8, inputs: [slots[1]] },
        { kind: "write", to: name, value: slots[2] },
    );
    for (const slot of [number, name]) {
        view.names.push(slot);
        view.own.push(slot);
    }
    return [name, 0, 0, "*"];
}

// An array or a number is held, and the array gets an element afterwards, or the number is replaced. Loans that were made before are used while it is held, or later, and new
// ones are made meanwhile: of the array, of an object on the way to it or of something else, each by itself or in an object.
function held(context, into, view) {
    const { chance, below, pick } = context;
    const made = chance(30) ? chest(context, into, view) : null;
    const all = places(context, view).filter(row => row.is[1] === "owned" && row.changes),
        targets = all.filter(row => row.is[0] === numbers || (row.is[0] === int && row.place.length > 1));
    if (targets.length === 0) {
        return;
    }
    const {
            place,
            is: [held],
        } = made === null ? pick(targets) : targets.find(row => key(row.place) === key(made)),
        older = [];
    const near = all.filter(row => row.place.every((step, i) => step === place[i]));
    const lend = () => {
        const from = pick(chance(70) ? near : all),
            access = chance(80) ? "mut" : "read";
        let slot = addLoanSlot(context, "temporary", from.is[0], access, view.scope);
        into.push({ kind: "lend", to: slot, from: from.place, access });
        if ([int, numbers].includes(from.is[0]) && access === "mut" && chance(50)) {
            const array = from.is[0] === numbers,
                object = addLoanSlot(context, "temporary", array ? keeper : editor, "owned", view.scope);
            into.push({ kind: "call", to: object, instance: array ? 10 : 1, inputs: [slot] });
            slot = object;
        }
        older.push(slot);
    };
    for (let count = below(3); count > 0; count -= 1) {
        lend();
    }
    const pin = addLoanSlot(context, "temporary", held, "read", view.scope),
        at = addLoanSlot(context, "temporary", int, "owned", view.scope),
        index = chance(50) ? "@" + at : "#" + below(2);
    const use = () => into.push({ kind: "call", instance: 0, inputs: [older.pop()] });
    into.push({ kind: "pin", to: pin, from: place });
    while (older.length !== 0 && chance(70)) {
        use();
    }
    if (chance(40)) {
        lend();
        use();
    }
    into.push({ kind: "set", to: at }, { kind: "unpin", from: pin });
    if (older.length !== 0 && chance(30)) {
        use();
    }
    into.push({ kind: "set", to: held === numbers ? [...place, index] : place });
    while (older.length !== 0) {
        use();
    }
}

function statement(context, into, view) {
    const { splitting, guarded, body, chance, below, pick, kinds } = context;
    if (splitting && chance(35)) {
        split(context, into, view);
        return;
    }
    if (chance(splitting ? 20 : 10)) {
        held(context, into, view);
        return;
    }
    const choice =
        splitting && view.depth !== 0 && chance(25)
            ? 13
            : view.depth === 0
              ? below(guarded ? 12 : 10)
              : below(guarded ? 21 : 14);
    if (choice > (view.depth === 0 ? 9 : 17)) {
        leave(context, into, view);
    } else if (choice > 13) {
        region(context, into, view);
    } else if (choice < 4) {
        const want = pick(kinds),
            from = makeValue(context, into, view, want);
        if (from === null) {
            return;
        }
        const to = addLoanSlot(context, "local", want[0], want[1], view.scope);
        into.push({ kind: "write", to, value: from });
        view.names.push(to);
        view.own.push(to);
    } else if (choice < 7) {
        const to = pick(places(context, view).filter(row => row.is[1] === "owned" && row.changes)),
            field = to.place.length > 1 && to.place.at(-1) !== "*";
        const base = field && places(context, view).find(row => key(row.place) === key(to.place.slice(0, -1)));
        const pin = field && chance(50) ? addLoanSlot(context, "temporary", base.is[0], "read", view.scope) : null;
        if (pin !== null) {
            into.push({ kind: "pin", to: pin, from: base.place });
        }
        const from = makeValue(context, into, view, to.is);
        if (pin !== null) {
            into.push({ kind: "unpin", from: pin });
        }
        // Moving the value can have taken the place away.
        if (from !== null && view.names.includes(to.place[0])) {
            into.push({ kind: "write", to: to.place, value: from });
        } else if (from !== null) {
            into.push({ kind: "call", instance: 0, inputs: [from] });
        }
    } else if (choice < 10) {
        const inputs = [
            makeValue(context, into, view, pick(kinds)),
            chance(50) ? makeValue(context, into, view, pick(kinds)) : null,
        ].filter(input => input !== null);
        into.push({ kind: "call", instance: 0, inputs });
    } else if (choice < 12) {
        into.push({
            kind: "choose",
            test: makeValue(context, into, view, [int, "owned"]),
            yes: arm(context, view),
            no: chance(50) ? [] : arm(context, view),
        });
    } else if (choice === 12) {
        into.push(...arm(context, view));
    } else {
        const mark = body.loops++,
            scope = body.scopes++,
            inside = { ...view, names: [...view.names], own: [], scope, depth: view.depth - 1 },
            start = [];
        inside.loops = [...view.loops, mark];
        start.push({
            kind: "choose",
            test: makeValue(context, start, inside, [int, "owned"]),
            yes: [{ kind: "break", mark }],
            no: [],
        });
        into.push({
            kind: "loop",
            mark,
            step: [],
            body: [{ kind: "scope", mark: scope, body: [...start, ...block(context, inside)] }],
        });
    }
}

function block(context, view) {
    const { below } = context;
    const into = [];
    for (let count = 1 + below(4); count > 0; count -= 1) {
        statement(context, into, view);
    }
    return into;
}

function arm(context, view) {
    const mark = context.body.scopes++;
    return [
        {
            kind: "scope",
            mark,
            body: block(context, { ...view, names: [...view.names], own: [], scope: mark, depth: view.depth - 1 }),
        },
    ];
}

function region(context, into, view) {
    const { below } = context;
    const form = below(3),
        row = { kind: "protect", body: arm(context, view) };
    if (form !== 1) {
        row.handler = arm(context, view);
        row.error = addLoanSlot(context, "error", int, "owned", row.handler[0].mark);
    }
    if (form === 0) {
        into.push(row);
        return;
    }
    const mark = context.body.scopes++;
    row.pending = addLoanSlot(context, "pending", int, "owned", mark);
    row.finalizer = arm(context, { ...view, result: { slot: null } });
    into.push({ kind: "scope", mark, body: [row] });
}

function leave(context, into, view) {
    const { chance, pick } = context;
    if (view.loops.length !== 0 && chance(40)) {
        into.push({ kind: "break", mark: pick(view.loops) });
    } else if (chance(40)) {
        into.push({ kind: "throw", error: makeValue(context, into, view, [int, "owned"]) });
    } else {
        end(context, into, view);
    }
}

function end(context, into, view) {
    const { returns } = context;
    const from = returns ? makeValue(context, into, view, [int, "mut"]) : null;
    if (returns && from === null) {
        into.push({ kind: "throw", error: makeValue(context, into, view, [int, "owned"]) });
    } else if (from === null) {
        into.push({ kind: "return" });
    } else {
        view.result.slot ??= addLoanSlot(context, "result", int, "mut", 0);
        into.push({ kind: "write", to: view.result.slot, value: from }, { kind: "return", value: view.result.slot });
    }
}

// Inputs are a lent pair, a lent editor and a view. Slot 3 is the result slot of the returns outside of a finalizer, if there is one.
// A `guarded` body has protected regions and more ways out. A `splitting` one has arrays that are split.
export function generateLoans(random, guarded = false, splitting = false) {
    const below = count => random() % count,
        chance = percent => below(100) < percent,
        pick = items => items[below(items.length)];
    const returns = chance(35);
    const slots = [
        { kind: "input", type: pair, content: "mut" },
        { kind: "input", type: editor, content: "mut" },
        { kind: "input", type: view },
    ];
    if (returns) {
        slots.push({ kind: "result", type: int, content: "mut" });
    }
    const body = { slots, scopes: 1, loops: 0, operations: [] };
    const context = { returns, slots, body, guarded, splitting, below, chance, pick, kinds: loanKinds(splitting) };
    const root = { names: [0, 1, 2], own: [], scope: 0, depth: 2, loops: [], result: { slot: 3 } };
    body.operations.push(...block(context, root), ...block(context, root));
    end(context, body.operations, root);
    return body;
}
