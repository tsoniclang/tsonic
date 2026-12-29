// Small libraries with each kind of type in each place of a signature, and with calls that no class answers. Nobody calls their functions.
const box = "export class Box {}\n",
    mark =
        "export class Mark { name: string; constructor(name: owned<string>) { this.name = move(name); } @drop end(this: mut<Mark>): void {} }\n";
const twin = "export class Twin implements Clone { left: int32; constructor() { this.left = 1; } }\n";
const none = "export interface None { ask(): int32; }\n",
    some =
        "export interface Some { ask(): int32; }\nexport class One implements Some { constructor() {} ask(): int32 { return 1; } }\n";
const pair = mark + "export class Pair<T> { first: T; constructor(first: owned<T>) { this.first = move(first); } }\n";

const holds = true;

// A name, the type, and what it needs. The value of a kind with `holds` can have loans inside.
const kinds = [
    ["number", "int32", ""],
    ["float", "float64", ""],
    ["truth", "boolean", ""],
    ["text", "string", ""],
    ["error", "Error", ""],
    ["plain class", "Box", box],
    ["class with a hook", "Mark", mark],
    ["class that can be copied", "Twin", twin],
    ["class with an argument", "Pair<Mark>", pair],
    ["interface without a class", "None", none, holds],
    ["interface with a class", "Some", some, holds],
    ["union", "string | Mark", mark],
    ["absence", "Mark | null", mark],
    ["absence of an interface", "None | null", none, holds],
    ["list", "Mark[]", mark],
    ["list of interfaces", "None[]", none, holds],
    ["array", "Mark[3]", mark],
    ["slice", "Slice<Mark>", mark],
    ["function", "(x: Box) => Mark", box + mark, holds],
    ["function that gives nothing", "() => void", "", holds],
    ["task", "Task<Box>", box],
    ["sequence", "Sequence<Mark>", mark],
    ["later sequence", "AsyncSequence<None>", none],
];

const asks = (input, result) => `interface Asked { ask(${input}): ${result}; }\n`;
const answers = (type, result) =>
    `${asks(`x: owned<${type}>`, result)}class Answer implements Asked { constructor() {} ask(x: owned<${type}>): ${result} { return move(x); } }\n`;
const through = (type, result) =>
    `function through(a: Asked, x: owned<${type}>): ${result} { return a.ask(move(x)); }\n`;

// A name, and the library for a type.
const places = [
    ["input", type => `export function run(x: ${type}): void {}`],
    ["input that changes", type => `export function run(x: mut<${type}>): void {}`],
    ["input that moves", type => `export function run(x: owned<${type}>): void {}`],
    ["loan as result", type => `export function run(x: ${type}): borrow<${type}, x> { return x; }`],
    ["result", type => `export function run(): ${type} { throw new Error("x"); }`],
    [
        "field",
        type =>
            `export class Holder { x: ${type}; constructor(x: owned<${type}>) { this.x = move(x); } }\nexport function run(x: owned<Holder>): void {}`,
    ],
    ["item", type => `export function* run(): Sequence<${type}> {}`],
    ["item after a failure", type => `export function* run(): Sequence<${type}> { throw new Error("x"); }`],
    ["later item", type => `export async function* run(): AsyncSequence<${type}> {}`],
    ["result of a task", type => `export async function run(): Task<${type}> { throw new Error("x"); }`],
    ["input of a task", type => `export async function run(x: owned<${type}>): Task<void> {}`],
    [
        "input of a function value",
        type => `export function run(f: (x: ${type}) => int32, x: ${type}): int32 { return f(x); }`,
    ],
    [
        "moved input of a function value",
        type => `export function run(f: (x: owned<${type}>) => void, x: owned<${type}>): void { f(move(x)); }`,
    ],
    ["result of a function value", type => `export function run(f: () => ${type}): ${type} { return f(); }`],
    [
        "input of an interface",
        type => `${asks(`x: ${type}`, "int32")}export function run(a: Asked, x: ${type}): int32 { return a.ask(x); }`,
    ],
    [
        "changed input of an interface",
        type => `${asks(`x: mut<${type}>`, "void")}export function run(a: Asked, x: mut<${type}>): void { a.ask(x); }`,
    ],
    [
        "moved input of an interface",
        type =>
            `${asks(`x: owned<${type}>`, "int32")}export function run(a: Asked, x: owned<${type}>): int32 { return a.ask(move(x)); }`,
    ],
    [
        "loan from a function value",
        type =>
            `export function run(f: (x: ${type}) => borrow<${type}, x>, x: ${type}): borrow<${type}, x> { return f(x); }`,
    ],
    [
        "loan from an interface",
        type =>
            `${asks(`x: ${type}`, `borrow<${type}, x>`)}export function run(a: Asked, x: ${type}): borrow<${type}, x> { return a.ask(x); }`,
    ],
    ["result of an interface", type => `${asks("", type)}export function run(a: Asked): ${type} { return a.ask(); }`],
    [
        "both of an interface with a class",
        (type, result) =>
            `${answers(type, result)}${through(type, result)}export function run(x: owned<${type}>): ${result} { return through(new Answer(), move(x)); }`,
    ],
];

// The places in which nobody owns the value. The language has a slice only there.
const lent = /^(?:input|input that changes|(?:changed )?input of an interface|input of a function value|loan .*)$/;

// No class of the program has these interfaces. Their calls get owners, literals and results of other calls.
const calls =
    mark +
    `interface None { put(x: owned<Mark>): int32; two(x: owned<Mark>, n: int32, y: owned<Mark>): Mark; stop(x: owned<Mark>): never;
    look(t: string[], u: Slice<int32>, w: string | Mark, f: (x: int32) => int32, e: owned<None | null>): void; later(x: owned<Mark>): Task<int32>; all(x: owned<Mark>): Sequence<int32>; }
function count(): int32 { return 3; }
export function nested(a: None, x: owned<Mark>): int32 { return a.put(a.two(new Mark("a"), count(), move(x))); }
export function guarded(a: None, x: owned<Mark>): int32 { try { return a.put(move(x)); } catch (error) { return 1; } finally { a.put(new Mark("b")); } }
export function ended(a: None, x: owned<Mark>, y: owned<Mark>): boolean { a.stop(move(x)); }
export function literals(a: None): void { a.look(["q"], [1, 2], "s", x => x + 1, null); a.look([], [], new Mark("c"), x => 1, null); }
export async function waits(a: owned<None>): Task<int32> { let sum = await a.later(new Mark("d")); for (const n of a.all(new Mark("e"))) sum += n; return sum; }
`;

// Each rejected signature reports the invalid type at its own declaration.
// If both ends of the same signature need ownership, the input is checked first.
function rejected(place, source) {
    const pattern =
        place === "both of an interface with a class" ? /owned<Slice<Mark>>/g : /owned<Slice<Mark>>|Slice<Mark>/g;
    const positions = Array.from(source.matchAll(pattern), match => ({
        code: "SIG11",
        module: ["app", "entry"],
        start: match.index,
        end: match.index + match[0].length,
    }));
    // Resolving the callable input fails before its enclosing result is checked.
    return place === "result of a function value" ? positions.slice(0, 1) : positions;
}

export const signatures = [{ name: "calls through an interface without a class", source: calls }];
export const refusedSignatures = [];
for (const [kind, type, needs, held] of kinds) {
    for (const [place, library] of places) {
        const source = needs + library(type, held ? `origins<${type}, x>` : type);
        const name = `${kind} as ${place}`;
        if (kind === "slice" && !lent.test(place)) {
            refusedSignatures.push({ name, source, expected: rejected(place, source) });
        } else {
            signatures.push({ name, source });
        }
    }
}
