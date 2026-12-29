// One for each operation that makes an edge without a place (part 0, "Loans of a program"): the program, and the edges that go to a node.
export const file =
    "class File { n: int32; constructor() { this.n = 1; } @drop drop(this: mut<File>): void { this.n = 0; } }\n";
export const sink =
    "interface Sink { put(p: mut<Point>): mut<Point, p>; }\nclass Left implements Sink { constructor() {} put(p: mut<Point>): mut<Point, p> { return p; } }\n";
export const edges = [
    [
        "an input of a function",
        "function set(p: mut<Point>): void { p.x = 1; } export function run(q: mut<Point>): void { set(q); }",
        { "set.p": ["same a temporary"] },
    ],
    [
        "a result of a function",
        "function pick(p: mut<Point>): mut<Point> { return p; } export function run(q: mut<Point>): void { let r: mut<Point> = pick(q); r.x = 1; }",
        { pick: ["same a temporary"] },
    ],
    [
        "a move of a loan into a field",
        "class Editor { p: mut<Point, p>; constructor(p: mut<Point>) { this.p = p; } } export function run(q: mut<Point>): void { const e = new Editor(q); }",
        { "Editor#p": ["same a temporary"] },
    ],
    [
        "a copy of a loan from a field",
        "class View { readonly text: borrow<Point, text>; constructor(text: Point) { this.text = text; } } function read(p: Point): int32 { return p.x; } export function run(q: Point): int32 { const v = new View(q); return read(v.text); }",
        { "View#text": ["same a temporary"] },
    ],
    [
        "a function that is a value",
        "function named(p: mut<Point>): mut<Point> { return p; } export function run(q: mut<Point>): void { const f = named; f(q).x = 1; }",
        {
            "input (mut<Point>) => mut<Point>": ["same a temporary", "same named.p"],
            "named.p": ["same input (mut<Point>) => mut<Point>"],
            "result (mut<Point>) => mut<Point>": ["same named"],
            named: ["same a temporary", "same result (mut<Point>) => mut<Point>"],
        },
    ],
    [
        "a capture of a loan",
        "function call(f: () => int32): int32 { return f(); } export function run(q: Point): int32 { return call(() => q.x); }",
        { "arrow 1.q": ["same a temporary"] },
    ],
    [
        "a value of an interface that lends its object",
        sink +
            "function use(s: Sink, p: mut<Point>): void { s.put(p).x = 1; } export function run(left: Left, q: mut<Point>): void { use(left, q); }",
        { "view Sink": ["same a temporary"], "Left.put.this": ["same a temporary"] },
    ],
    [
        "an operation that releases elements",
        file + "export function run(files: mut<File[]>): void { files.clear(); }",
        { "released File[]": ["same a temporary"], "released File": ["crossing part released File[]"] },
    ],
    [
        "the hook of a type",
        file + "export function run(): void { const f = new File(); }",
        { "File.drop.this": ["same released File"] },
    ],
    [
        "a release of a field",
        file +
            "class Box { readonly file: File; constructor() { this.file = new File(); } } export function run(): void { const b = new Box(); }",
        { "released File": ["part released Box"] },
    ],
    [
        "a release of a field of a shared object",
        file +
            "@reference class Far { readonly file: File; constructor() { this.file = new File(); } } export function run(): void { const b = new Far(); }",
        { "released File": ["crossing part released Far"] },
    ],
    [
        "a release of an inline cell payload",
        'import { enclose } from "lang:cell";' +
            file +
            "export function run(): void { const cell = enclose<File>(new File()); }",
        { "released File": ["part released UnsafeCell<File>"] },
    ],
    [
        "a release of the elements of an array",
        file + "export function run(): void { const b: File[2] = [new File(), new File()]; }",
        { "released File": ["part released File[2]"] },
    ],
    [
        "a release of an arm",
        file + "export function run(c: boolean): void { const b: File | null = c ? new File() : null; }",
        { "released File": ["part released File | null"] },
    ],
    [
        "a release of list elements",
        file + "export function run(): void { const b: File[] = [new File()]; }",
        { "released File": ["crossing part released File[]"] },
    ],
    [
        "a release of a capture",
        file +
            "function read(f: File): int32 { return f.n; } export function run(): int32 { const kept = new File(); const f = move((): int32 => read(kept)); return f(); }",
        { "released File": ["part arrow 1.kept"] },
    ],
];

// The result of the operation goes through temporaries, so what counts is the only edge on the way that begins a new loan.
export const parts = [
    [
        "a slice of a list",
        "export function run(list: mut<int32[]>): void { let part: mut<Slice<int32>> = list.slice(1); part[0] = 1; }",
        { "run.part": ["crossing part"] },
    ],
    [
        "a slice of an array",
        "export function run(list: mut<int32[4]>): void { let part: mut<Slice<int32>> = list.slice(1); part[0] = 1; }",
        { "run.part": ["part"] },
    ],
    [
        "the halves of a list",
        "export function run(list: mut<int32[]>): void { let [low, high]: mut<Slice<int32>> = list.split(1); low[0] = high[0]; }",
        { "run.low": ["crossing part"], "run.high": ["crossing part"] },
    ],
    [
        "the halves of an array",
        "export function run(list: mut<int32[4]>): void { let [low, high]: mut<Slice<int32>> = list.split(1); low[0] = high[0]; }",
        { "run.low": ["part"], "run.high": ["part"] },
    ],
];

export const projections = [
    ["read", "storage", "Block<int32>", "borrow", "unsafe(() => read(owner, 0))"],
    ["edit", "storage", "mut<Block<int32>>", "mut", "unsafe(() => edit(owner, 0))"],
    ["inspect", "cell", "UnsafeCell<int32>", "borrow", "unsafe(() => inspect(owner))"],
    ["access", "cell", "UnsafeCell<int32>", "mut", "unsafe(() => access(owner))"],
    ["exclusive", "cell", "mut<UnsafeCell<int32>>", "mut", "exclusive(owner)"],
];
