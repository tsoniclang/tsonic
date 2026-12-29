// Programs in which one slot holds two functions, one after the other. What the body does with each of them counts, also if only
// the first one, or only the second one, does something that matters. In the twin the two functions have a name of their own.

const lines = [
    'import { drop, finish } from "lang:classes";',
    'import { Send } from "lang:capabilities";',
    'import { Sequence } from "lang:sequences";',
    'import { free, tied } from "native";',
    "type F = () => void;",
    "class K { n: int32; constructor() { this.n = 1; } look(): void {} @drop close(this: mut<K>): void { tied(); } }",
    "class Plain { n: int32; constructor() { this.n = 1; } look(): void {} }",
    "class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }",
    "class Has { g: F; constructor(g: owned<F>) { this.g = move(g); } }",
    "function pass(g: owned<F>): F { return move(g); }",
    'function maybe(c: boolean): void { if (c) throw new Error("on the way"); }',
    "async function later(g: owned<F>): Task<F> { return move(g); }",
    "function* items(g: owned<F>): Sequence<F> { yield move(g); }",
    "function send<T extends Send>(t: T): void {}",
];
// What a function does: nothing, something tied to the thread when it is called, or when it is released. `h` is a function of the
// caller, so its release can also fail.
const functions = [
    ["nothing", n => [`const p${n} = new Plain();`, `move(() => { p${n}.look(); free(); })`]],
    ["the call", () => ["", "() => { tied(); }"]],
    ["the release", n => [`const k${n} = new K();`, `move(() => { k${n}.look(); })`]],
    ["a release that fails", n => ["", `move(() => { h${n}(); })`]],
];

// How a slot gets the first function `a` and the second one `b`. `one` and `two` are what is done with it before and after. The caller
// gives a form with `caller` its first function, so nothing is known about it. With `lent` a function that gets the slot stores the
// second one. With `inner` the second function cannot take over anything from outside. With `apart` the slot gets only one of them, and with `either` each use can be one of both.
const forms = [
    ["input", { caller: true }, (b, one, two) => `${one("g")} ${b.first} g = ${b.value}; ${two("g")}`],
    [
        "part of an input",
        { caller: true, input: "r: owned<{ g: F }>" },
        (b, one, two) => `let { g } = move(r); ${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "input that is assigned in one branch",
        { caller: true },
        (b, one, two) => `${one("g")} if (c) { ${b.first} g = ${b.value}; ${two("g")} }`,
    ],
    [
        "input that is assigned in a loop",
        { caller: true, inner: true },
        (b, one, two) => `${one("g")} for (let i = 0; i < 2; i += 1) { ${b.first} g = ${b.value}; ${two("g")} }`,
    ],
    [
        "input that is assigned in a handler",
        { caller: true },
        (b, one, two) => `${one("g")} try { maybe(c); } catch { ${b.first} g = ${b.value}; ${two("g")} }`,
    ],
    [
        "input that is lent",
        { caller: true, lent: true, inner: true },
        (b, one, two) => `${one("g")} put(g); ${two("g")}`,
    ],
    [
        "input that is given on",
        { caller: true },
        (b, one, two) => `let f = move(g); ${one("f")} ${b.first} f = ${b.value}; ${two("f")}`,
    ],
    [
        "input for change",
        { caller: true, input: "g: mut<F>", inner: true },
        (b, one, two) => `${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "input that can be absent",
        { caller: true, input: "g: owned<F | null>" },
        (b, one, two) => `if (g !== null) { ${one("g")} } ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "local",
        {},
        (a, b, one, two) => `${a.first} let g: F = ${a.value}; ${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "local without a value",
        {},
        (a, b, one, two) => `let g: F; ${a.first} g = ${a.value}; ${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "local with one of two",
        { apart: true },
        (a, b, one, two) =>
            `let g: F; if (c) { ${a.first} g = ${a.value}; ${one("g")} } else { ${b.first} g = ${b.value}; ${two("g")} }`,
    ],
    [
        "local that is assigned in a loop",
        { either: true, inner: true },
        (a, b, one, two) =>
            `${a.first} let g: F = ${a.value}; for (let i = 0; i < 2; i += 1) { ${one("g")} ${b.first} g = ${b.value}; } ${two("g")}`,
    ],
    [
        "local that is assigned in a handler",
        {},
        (a, b, one, two) =>
            `${a.first} let g: F = ${a.value}; try { ${one("g")} maybe(c); } catch { ${b.first} g = ${b.value}; ${two("g")} }`,
    ],
    [
        "local that is lent",
        { lent: true, inner: true },
        (a, b, one, two) => `${a.first} let g: F = ${a.value}; ${one("g")} put(g); ${two("g")}`,
    ],
    [
        "choice",
        { apart: true, either: true },
        (a, b, one, two) => `${a.first} ${b.first} const g: F = c ? ${a.value} : ${b.value}; ${one("g")} ${two("g")}`,
    ],
    [
        "field",
        {},
        (a, b, one, two) =>
            `${a.first} let has = new Has(${a.value}); ${one("has.g")} ${b.first} has.g = ${b.value}; ${two("has.g")}`,
    ],
    [
        "element",
        {},
        (a, b, one, two) =>
            `${a.first} let all: F[] = [${a.value}]; ${one("all[0]")} ${b.first} all[0] = ${b.value}; ${two("all[0]")}`,
    ],
    [
        "capture that is owned",
        { inner: true },
        (a, b, one, two) =>
            `${a.first} let g: F = ${a.value}; let run = move(() => { ${one("g")} ${b.first} g = ${b.value}; ${two("g")} }); run();`,
    ],
    [
        "capture that is lent",
        { inner: true },
        (a, b, one, two) =>
            `${a.first} let g: F = ${a.value}; let run = () => { ${one("g")} ${b.first} g = ${b.value}; ${two("g")} }; run();`,
    ],
    [
        "part of a record",
        {},
        (a, b, one, two) =>
            `${a.first} let { g } = { g: ${a.value} }; ${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "part of an object",
        {},
        (a, b, one, two) =>
            `${a.first} const has = new Has(${a.value}); let { g } = move(has); ${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "part of a list",
        {},
        (a, b, one, two) =>
            `${a.first} let all: F[] = [${a.value}]; let [g, ...rest] = move(all); ${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "last of a list",
        {},
        (a, b, one, two) =>
            `${a.first} let all: F[] = [${a.value}]; let g = all.pop(); if (g !== null) { ${one("g")} } ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "item of a sequence",
        { inner: true },
        (a, b, one, two) =>
            `${a.first} for (const next of items(${a.value})) { let g = move(next); ${one("g")} ${b.first} g = ${b.value}; ${two("g")} }`,
    ],
    [
        "result of a call",
        {},
        (a, b, one, two) => `${a.first} let g = pass(${a.value}); ${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "result of a wait",
        { waits: true },
        (a, b, one, two) =>
            `${a.first} let g = await later(${a.value}); ${one("g")} ${b.first} g = ${b.value}; ${two("g")}`,
    ],
    [
        "value in place of nothing",
        {},
        (a, b, one, two) =>
            `${a.first} let g: F | null = null; g = ${a.value}; if (g !== null) { ${one("g")} } ${b.first} g = ${b.value}; ${two("g")}`,
    ],
];
// The same for a slot that gets one function. Then the slot is as good as the name.
const single = [
    ["constant", (a, use) => `${a.first} const g: F = ${a.value}; ${use("g")}`],
    ["variable", (a, use) => `${a.first} let g: F = ${a.value}; ${use("g")}`],
    ["variable without a value", (a, use) => `let g: F; ${a.first} g = ${a.value}; ${use("g")}`],
    ["variable that is given on", (a, use) => `${a.first} let f: F = ${a.value}; const g = move(f); ${use("g")}`],
    [
        "variable in a loop",
        (a, use) => `for (let i = 0; i < 2; i += 1) { ${a.first} let g: F = ${a.value}; ${use("g")} }`,
    ],
];

const nothing = () => "",
    call = place => `${place}();`;
const uses = [
    ["released", nothing, nothing],
    ["first called", call, nothing],
    ["second called", nothing, call],
    ["both called", call, call],
];

// `kept` is a value that the function still has to finish, so nothing before may fail. A call of any function can.
function program(code, { waits = false, input }, needs, kept) {
    const inputs = [
        "c: boolean",
        ...[1, 2].filter(n => code.includes(`h${n}()`)).map(n => `h${n}: owned<F>`),
        ...(input === undefined ? [] : [input]),
    ].join(", ");
    const [word, type] = waits ? ["async ", "Task<void>"] : ["", "void"];
    if (kept) {
        return [
            ...lines,
            ...needs,
            `export ${word}function go(${inputs}): ${type} { const t = new Ticket(); ${code} move(t).end(); }`,
        ].join("\n");
    }
    return [
        ...lines,
        ...needs,
        `class A { n: int32; constructor() { this.n = 1; } ${word}go(${inputs}): ${type} { ${code} } }`,
        "export function run(a: A): void { send(a); }",
    ].join("\n");
}

function twin(first, b, one, two, { apart = false, either = false }) {
    const all = either ? place => one(place) + two(place) : null;
    const before = (all ?? one)("x"),
        after = `${b.first} const y: F = ${b.value}; ${(all ?? two)("y")}`;
    if (first === null) {
        return `${before} move(x); ${after}`;
    }
    const named = `${first.first} const x: F = ${first.value}; ${before}`;
    return apart ? `${named} ${after}` : `{ ${named} } ${after}`;
}

const made = functions.map(([name, make]) => [
    name,
    n => {
        const [first, value] = make(n);
        return { first, value };
    },
]);

// The named form releases its first value before the ticket unless both
// remain live. The thread proof counts both constructions, even without a call.
const tied = name => name === "the call" || name === "the release";
const mayFail = name => name === "unknown" || name === "a release that fails";

function* two(kept) {
    for (const [form, how, write] of forms) {
        for (const [nameA, a] of how.caller ? [["unknown", null]] : made) {
            for (const [nameB, b] of made) {
                if (how.inner && nameB === "a release that fails") {
                    continue;
                }
                for (const [use, one, other] of kept ? uses.slice(0, 1) : uses) {
                    const second = b(2),
                        needs = how.lent
                            ? [`function put(g: mut<F>): void { ${second.first} g = ${second.value}; }`]
                            : [];
                    const parts = how.caller ? [second, one, other] : [a(1), second, one, other];
                    yield {
                        name: [form, nameA, nameB, use].join(" / "),
                        exact: false,
                        refused: kept ? !how.apart && mayFail(nameA) : tied(nameA) || tied(nameB),
                        slot: program(
                            write(...parts),
                            { ...how, input: how.caller ? (how.input ?? "g: owned<F>") : undefined },
                            needs,
                            kept,
                        ),
                        named: program(
                            twin(how.caller ? null : a(1), second, one, other, how),
                            { ...how, input: how.caller ? "x: owned<F>" : undefined },
                            [],
                            kept,
                        ),
                    };
                }
            }
        }
    }
}

function* alone(kept) {
    for (const [form, write] of single) {
        for (const [name, a] of made) {
            for (const [use, one] of kept ? uses.slice(0, 1) : uses.slice(0, 2)) {
                if (form === "variable in a loop" && name === "a release that fails") {
                    continue;
                }
                const { first, value } = a(1);
                // The block ends before the value is finished.
                yield {
                    name: [form, name, use].join(" / "),
                    exact: true,
                    refused: kept ? mayFail(name) : tied(name),
                    slot: program(`{ ${write(a(1), one)} }`, {}, [], kept),
                    named: program(`{ ${first} const x: F = ${value}; ${one("x")} }`, {}, [], kept),
                };
            }
        }
    }
}

// An arrow that owns the slot does not know what is in it when it begins.
function* owned() {
    for (const [name, b] of made.slice(0, 3)) {
        const { first, value } = b(2),
            start = "const t = new Ticket();",
            end = "move(t).end();";
        const inside = (inputs, code) => [...lines, `export function go(${inputs}): void { ${code} }`].join("\n");
        yield {
            name: `slot of an arrow / ${name}`,
            exact: false,
            refused: true,
            slot: inside("g: owned<F>", `let run = move(() => { ${start} ${first} g = ${value}; ${end} }); run();`),
            named: inside("x: owned<F>", `${start} move(x); ${first} const y: F = ${value}; ${end}`),
        };
    }
}

export function* programs() {
    yield* owned();
    for (const kept of [false, true]) {
        yield* two(kept);
        yield* alone(kept);
    }
}
