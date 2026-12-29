// Compare a slot with separate names. Each function or interface value
// made here contributes its own thread effects. A caller's value adds none.
// A failure on release is a separate question about what the slot may hold.

const lines = [
    'import { drop, finish } from "lang:classes";',
    'import { Send, Clone } from "lang:capabilities";',
    'import { free, tied } from "native";',
    "type F = () => void;",
    "class K { n: int32; constructor() { this.n = 1; } look(): void {} @drop close(this: mut<K>): void { tied(); } }",
    "class Plain { n: int32; constructor() { this.n = 1; } look(): void {} }",
    'import { operators } from "lang:arithmetic";',
    "class Copied implements Clone { g: F; constructor() { this.g = free; } [operators.clone](this: Copied): Copied { return new Copied(); } }",
    "class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }",
    "class Has { g: F; constructor(g: owned<F>) { this.g = move(g); } }",
    "class Box<T> { v: T; constructor(v: owned<T>) { this.v = move(v); } }",
    "interface Shown { go(): void; }",
    "class Quiet implements Shown { constructor() {} go(): void { free(); } }",
    "class Loud implements Shown { constructor() {} go(): void { tied(); } }",
    "class Heavy implements Shown { k: K; constructor() { this.k = new K(); } go(): void { free(); } }",
    "function send<T extends Send>(t: T): void {}",
];
const kinds = ["nothing", "the call", "the release"];
const objects = ["new Quiet()", "new Loud()", "new Heavy()"];
// An arrow of each kind. `inputs` are its parameters, and `last` is its last statement.
const arrow = (kind, n, inputs = "", last = "") =>
    [
        { first: `const p${n} = new Plain();`, value: `move((${inputs}) => { p${n}.look(); free(); ${last} })` },
        { first: "", value: `(${inputs}) => { tied(); ${last} }` },
        { first: `const k${n} = new K();`, value: `move((${inputs}) => { k${n}.look(); ${last} })` },
    ][kind];
const plain = (kind, n) => arrow(kind, n);
const shown = kind => ({ first: "", value: objects[kind] });

// Closed holders: the type, a value of it around `a`, the call, and the ways in which it gets the second value.
const holders = [
    [
        "class",
        "Has",
        plain,
        a => `new Has(${a})`,
        o => `${o}.g();`,
        [
            ["whole", (o, b) => `${o} = new Has(${b});`],
            ["field", (o, b) => `${o}.g = ${b};`],
        ],
    ],
    [
        "record",
        "{ g: F }",
        plain,
        a => `{ g: ${a} }`,
        o => `${o}.g();`,
        [
            ["whole", (o, b) => `${o} = { g: ${b} };`],
            ["field", (o, b) => `${o}.g = ${b};`],
        ],
    ],
    [
        "list",
        "F[]",
        plain,
        a => `[${a}]`,
        o => `${o}[0]();`,
        [
            ["whole", (o, b) => `${o} = [${b}];`],
            ["element", (o, b) => `${o}[0] = ${b};`],
            ["cleared and filled", (o, b) => `${o}.clear(); ${o}.push(${b});`],
        ],
    ],
    [
        "generic class",
        "Box<F>",
        plain,
        a => `new Box<F>(${a})`,
        o => `${o}.v();`,
        [
            ["whole", (o, b) => `${o} = new Box<F>(${b});`],
            ["field", (o, b) => `${o}.v = ${b};`],
        ],
    ],
    ["interface", "Shown", shown, a => a, o => `${o}.go();`, [["whole", (o, b) => `${o} = ${b};`]]],
    [
        "class with an interface",
        "Box<Shown>",
        shown,
        a => `new Box<Shown>(${a})`,
        o => `${o}.v.go();`,
        [
            ["whole", (o, b) => `${o} = new Box<Shown>(${b});`],
            ["field", (o, b) => `${o}.v = ${b};`],
        ],
    ],
];
const calls = [
    ["released", false, false],
    ["first called", true, false],
    ["second called", false, true],
    ["both called", true, true],
];

const inClass = (inputs, code, more, wrong, types = "") =>
    [
        ...lines,
        ...more,
        `class A { n: int32; constructor() { this.n = 1; } go${types}(${inputs}): void { ${code} } }`,
        `export function run(a: A): void { ${wrong ? "send(a);" : ""} }`,
    ].join("\n");
const alone = (inputs, code, more, wrong, types = "") =>
    [
        ...lines,
        ...more,
        `export function go${types}(${inputs}): void { ${wrong ? `const t = new Ticket(); ${code} move(t).end();` : code} }`,
    ].join("\n");
const forms = [
    ["on another thread", "SEND01", inClass],
    ["before the end", "FINISH02", alone],
];

// A finish obligation observes an unknown release. A thread bound observes
// the concrete functions made in this body, even if they are never called.
function* pair(name, tied, [family, code, around], slot, named, build = (body, wrong) => around(...body, [], wrong)) {
    for (const [form, body] of [
        ["a slot", slot],
        ["names", named],
    ]) {
        const first = build(body, true);
        yield {
            name: [...name, family, form].join(" / "),
            right: build(body, false),
            ...(around === inClass && !tied ? { control: first } : { code, more: true, wrong: first }),
        };
    }
}

function* closed() {
    for (const [holder, type, make, around, call, ways] of holders) {
        for (const [way, store] of ways) {
            for (const [kind, second] of kinds.entries()) {
                const b = make(kind, 2),
                    text = `${b.first} ${store("o", b.value)}`,
                    y = `${b.first} const y: ${type} = ${around(b.value)};`;
                for (const [use, one, two] of calls) {
                    const used = (o, yes) => (yes ? call(o) : ""),
                        name = [holder, way, second, use];
                    const slot = `${used("o", one)} ${text} ${used("o", two)}`;
                    const last = `${y} ${used("y", two)}`;
                    const named = [`x: owned<${type}>`, `${used("x", one)} move(x); ${last}`];
                    for (const form of use === "released" ? forms : forms.slice(0, 1)) {
                        for (const mode of ["owned", "mut"]) {
                            yield* pair(
                                [`input ${mode}`, ...name],
                                kind !== 0,
                                form,
                                [`o: ${mode}<${type}>`, slot],
                                named,
                            );
                        }
                    }
                    for (const [other, first] of kinds.entries()) {
                        const a = make(other, 1);
                        yield* pair(
                            [`local with ${first}`, ...name],
                            other !== 0 || kind !== 0,
                            forms[0],
                            ["", `${a.first} let o: ${type} = ${around(a.value)}; ${slot}`],
                            ["", `{ ${a.first} const x: ${type} = ${around(a.value)}; ${used("x", one)} } ${last}`],
                        );
                    }
                }
            }
        }
    }
}

// Slots with a type parameter: the type, the second value, the call, and the inputs that both need. `T` is the parameter.
const thrown = 'throw new Error("a");';
const open = [
    ["function that gives T", "() => T", kind => arrow(kind, 2, "", thrown), g => `out.push(${g}());`, "out: mut<T[]>"],
    ["function that gets T", "(x: T) => void", kind => arrow(kind, 2, "x: T"), g => `${g}(s);`, "s: T"],
];
// The slot itself, or the field of a generic class.
const places = [
    ["input", type => `o: owned<${type}>`, "o"],
    ["input for change", type => `o: mut<${type}>`, "o"],
    ["field", type => `o: owned<Box<${type}>>`, "o.v"],
    ["field for change", type => `o: mut<Box<${type}>>`, "o.v"],
];
// Whether only the definition is there, or also a call that makes an instance.
const instances = [
    ["definition", null],
    ["instance with a number", "int32"],
    ["instance with a function", "F"],
];

const joined = (...inputs) => inputs.filter(input => input !== "").join(", ");
const names = inputs =>
    inputs
        .split(", ")
        .filter(input => input !== "")
        .map(input => {
            const [name, type] = input.split(": ");
            return type.startsWith("owned<") ? `move(${name})` : name;
        })
        .join(", ");

// The generic function is what the family checks, or this calls it with a type for `T`.
const generic =
    (around, type) =>
    ([inputs, code], wrong) =>
        type === null
            ? around(inputs, code, [], wrong, "<T>")
            : around(
                  inputs.replace(/\bT\b/g, type),
                  `work<${type}>(${names(inputs)});`,
                  [`function work<T>(${inputs}): void { ${code} }`],
                  wrong,
              );

function* opened() {
    for (const [form, type, make, call, more] of open) {
        for (const [place, input, path] of places) {
            for (const [instance, argument] of instances) {
                for (const [kind, second] of kinds.entries()) {
                    for (const [use, one, two] of calls) {
                        const b = make(kind),
                            used = (g, yes) => (yes ? call(g) : "");
                        const slot = `${used(path, one)} ${b.first} ${path} = ${b.value}; ${used(path, two)}`;
                        const [x, first] =
                            path === "o" ? ["x", `x: owned<${type}>`] : ["x.v", `x: owned<Box<${type}>>`];
                        const named = `${used(x, one)} move(x); ${b.first} const y: ${type} = ${b.value}; ${used("y", two)}`;
                        for (const family of use === "released" ? forms : forms.slice(0, 1)) {
                            yield* pair(
                                [form, place, instance, second, use],
                                kind !== 0,
                                family,
                                [joined(input(type), more), slot],
                                [joined(first, more), named],
                                generic(family[2], argument),
                            );
                        }
                    }
                }
            }
        }
    }
}

// The duty of an open T becomes known in the instance. Compare each
// admissible choice to a concrete owner that requires an explicit end.
function* values() {
    for (const [place, input, path] of places) {
        const code = `${path} = move(b);`,
            inputs = joined(input("T"), "b: owned<T>");
        const program = type => generic(alone, type)([inputs, code], false);
        const duties = ["Ticket", "Box<Ticket>", "{ item: Ticket }"];
        for (const [i, [instance, argument]] of instances.entries()) {
            yield {
                name: ["value of T", place, instance, duties[i]].join(" / "),
                code: "FINISH02",
                more: true,
                wrong: program(duties[i]),
                right: program(argument),
            };
        }
        for (const family of forms) {
            const program = type =>
                generic(family[2], type)([inputs, code], true).replace("work<T>", "work<T extends Clone>");
            const name = ["value of T with a bound", place, family[0]].join(" / ");
            const copied = program("Copied");
            yield {
                name,
                right: program("int32"),
                ...(family[2] === inClass ? { control: copied } : { code: family[1], more: true, wrong: copied }),
            };
        }
    }
}

export function* programs() {
    yield* closed();
    yield* opened();
    yield* values();
}
