import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient, inlineDeclarations } from "../build.mjs";

const api = await compileClient("test/program/ownership/loans.tsonic.ts", { roots: ["src/index.ts"] });

const range = count => Array.from({ length: count }, (_, i) => i);

function compile(text, native = null) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    const imports = 'import { finish, drop, reference } from "lang:classes";';
    api.addModule(project, "app", "entry.ts", Buffer.from(imports + "\n" + text));
    if (native !== null) {
        const facts = { fails: false, thread: "any", requires: "nothing", inputs: [{ keeps: false, escapes: "result" }] };
        api.addModule(project, "app", "native.ts", Buffer.from(inlineDeclarations(native, [{ id: "native#pass", name: "pass", facts }])));
    }
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual([...result.diagnostics].map(row => [row.code, row.site.line, row.site.column]), []);
    assert.ok(result.program, JSON.stringify([result.issue, result.limit]));
    return result.program;
}

test("closed classes report their own mandatory finish independently of drop", () => {
    const program = compile(`
class Work { @finish end(this: owned<Work>): void {} }
class File { @drop close(this: mut<File>): void {} }
export function run(w: owned<Work>, f: owned<File>): void { move(w).end(); }`);
    const rows = range(api.classCount(program)).map(i => [api.className(program,i),api.requiresFinish(program,i)]);
    assert.deepEqual(Object.fromEntries(rows), {Work:true, File:false});
});

// The named nodes of a program: `f.x` a slot, `f` a result, `arrow 1` the first arrow, `Class#x` a field.
function flowOf(text, native = null) {
    const program = compile(text, native), flow = api.loanFlow(program), nodes = new Map();
    assert.equal(api.sound(program, flow), true);
    let arrows = 0;
    for (const body of range(api.bodyCount(program))) {
        const name = api.bodyText(program, body) ?? "arrow " + (arrows += 1);
        nodes.set(name, api.resultNode(program, flow, body));
        for (const slot of range(api.slotCount(program, body))) {
            const text = api.slotText(program, body, slot);
            if (text !== null) nodes.set(name + "." + text, api.slotNode(flow, body, slot));
        }
    }
    for (const row of range(api.classCount(program))) {
        for (const field of range(api.fieldCount(program, row))) {
            nodes.set(api.className(program, row) + "#" + api.fieldName(program, row, field), api.fieldNode(program, flow, row, field));
        }
    }
    for (const type of range(api.typeCount(program))) {
        const text = api.typeText(program, type);
        for (const [kind, node] of [["view", api.viewNode(flow, type)], ["released", api.releasedNode(flow, type)]]) {
            if (text !== null && node !== null) nodes.set(kind + " " + text, node);
        }
        const count = text === null ? null : api.parameterCount(program, type);
        if (count === null) continue;
        if (count > 0) nodes.set("input " + text, api.functionNode(flow, type, 0));
        nodes.set("result " + text, api.functionNode(flow, type, count));
    }
    nodes.set("outside", api.outsideNode(flow));
    const at = name => { assert.ok(nodes.has(name), name + " in " + [...nodes.keys()].join("; ")); return nodes.get(name); };
    const list = (name, origins, crossing) => {
        const marks = api.reached(flow, at(name), origins, crossing);
        if (!origins) {
            for (const [other, node] of nodes) {
                const sources = api.reached(flow, node, true, crossing);
                assert.equal(api.marked(marks, node), api.marked(sources, at(name)), name + " to " + other);
            }
        }
        return [...nodes].filter(([other, node]) => other !== name && api.marked(marks, node)).map(([other]) => other).sort();
    };
    const edges = node => { const found = api.edgesTo(flow, node); return range(api.size(found)).map(i => api.value(found, i)).map(edge => ({ kind: api.kindOf(flow, edge), from: api.beginning(flow, edge) })); };
    return {
        origins: (name, crossing = true) => list(name, true, crossing), uses: (name, crossing = true) => list(name, false, crossing),
        steps: name => { const v = api.lentSteps(flow, at(name)); return range(api.size(v)).map(i => api.value(v, i)); },
        facts: name => ["replaced", "changed"].filter(key => api[key](flow, at(name))),
        into: name => edges(at(name)).filter(row => row.kind !== "lends").map(row => `${row.kind} ${[...nodes].find(([, node]) => node === row.from)?.[0] ?? "a temporary"}`).sort(),
        // How an element or a part is reached: through temporaries, up to the first node with a name.
        through: name => {
            const kinds = [], named = new Set(nodes.values());
            for (let next = [at(name)]; next.length > 0;) {
                const rows = edges(next.pop());
                kinds.push(...rows.map(row => row.kind));
                next.push(...rows.map(row => row.from).filter(node => !named.has(node)));
            }
            return kinds.filter(kind => kind !== "lends" && kind !== "same");
        },
                owned: name => api.owned(flow, at(name)),
        compared: name => api.comparedLater(flow, at(name)), changed: name => api.changedLater(flow, at(name)),
    };
}

const point = "class Point { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }\n";

test("a loan goes through a result, a copy and a call to what is done with it", () => {
    const flow = flowOf(point + `
function pick(a: mut<Point>): mut<Point> { return a; }
function part(b: mut<Point>): mut<int32> { return b.x; }
function set(n: mut<int32>): void { n = 3; }
function put(p: mut<Point>): void { p = new Point(1, 2); }
function look(q: Point): int32 { return q.y; }
export function run(): int32 {
    let one = new Point(1, 2);
    let two = new Point(3, 4);
    set(part(pick(one)));
    put(two);
    return look(one) + look(two);
}
`);
    assert.deepEqual(flow.steps("part.b"), [1]);
    assert.deepEqual(flow.origins("set.n"), ["part", "part.b", "pick", "pick.a", "run.one"]);
    assert.deepEqual(flow.origins("put.p"), ["run.two"]);
    assert.deepEqual(flow.origins("look.q"), ["run.one", "run.two"]);
    assert.deepEqual(flow.uses("run.two"), ["look.q", "put.p"]);
    assert.deepEqual(["set.n", "put.p", "look.q", "part.b"].map(flow.facts), [["replaced"], ["replaced"], [], []]);
});

test("a write to a part is no write to the whole", () => {
    const flow = flowOf(point + `
class Pair { a: Point; b: Point; constructor() { this.a = new Point(1, 2); this.b = new Point(3, 4); } }
function part(p: mut<Pair>): void { p.a.x = 2; }
function whole(p: mut<Pair>): void { p = new Pair(); }
function element(v: mut<int32[4]>): void { v[1] = 2; }
export function run(): void { let pair = new Pair(); part(pair); whole(pair); let v: int32[4] = [1, 2, 3, 4]; element(v); }
`);
    assert.deepEqual(["part.p", "whole.p", "element.v"].map(flow.facts), [["changed"], ["replaced"], ["changed"]]);
});

test("the way into another object is marked", () => {
    const flow = flowOf(point + `
@reference class Node { at: Point; constructor() { this.at = new Point(1, 2); } }
class Row { at: Point; constructor() { this.at = new Point(1, 2); } }
function set(p: mut<Point>): void { p.x = 1; }
export function run(): void {
    let row = new Row(); set(row.at);
    let node = new Node(); set(node.at);
    let list: Point[] = [new Point(1, 2)]; set(list[0]);
    let fixed: Point[2] = [new Point(1, 2), new Point(1, 2)]; set(fixed[1]);
}
`);
    assert.deepEqual(flow.origins("set.p"), ["run.fixed", "run.list", "run.node", "run.row"]);
    assert.deepEqual(flow.origins("set.p", false), ["run.fixed", "run.row"]);
});

test("a loan in a field has the field as its node", () => {
    const flow = flowOf(point + `
class View { readonly text: borrow<Point, text>; constructor(text: Point) { this.text = text; } }
class Editor { p: mut<Point, p>; constructor(p: mut<Point>) { this.p = p; } set(this: mut<Editor>): void { this.p.x = 2; } }
function read(p: Point): int32 { return p.x; }
export function run(): int32 {
    let one = new Point(1, 2);
    const two = new Point(3, 4);
    let editor = new Editor(one); editor.set();
    const view = new View(two);
    return read(view.text);
}
`);
    assert.deepEqual(flow.origins("read.p"), ["View#text", "View.constructor.text", "run.two"]);
    assert.deepEqual(flow.origins("Editor#p"), ["Editor.constructor.p", "run.one"]);
    assert.deepEqual([flow.facts("Editor#p"), flow.facts("View#text"), flow.facts("Editor.set.this")], [["changed"], [], []]);
});

test("a function type joins every function that becomes a value of it", () => {
    const flow = flowOf(point + `
function named(p: mut<Point>): void { p.x = 1; }
function direct(p: mut<Point>): void { p.x = 1; }
function apply(use: (p: mut<Point>) => void, q: mut<Point>): void { use(q); }
export function run(): void {
    let one = new Point(1, 2);
    let two = new Point(1, 2);
    apply(named, one);
    apply(r => { r.y = 2; }, one);
    direct(two);
}
`);
    const type = "input (mut<Point>) => void";
    assert.deepEqual(flow.origins("named.p"), ["apply.q", "arrow 1.r", type, "run.one"]);
    assert.deepEqual(flow.origins("arrow 1.r"), ["apply.q", type, "named.p", "run.one"]);
    assert.deepEqual(flow.origins("direct.p"), ["run.two"]);
});

test("a capture is a loan of the variable", () => {
    const flow = flowOf(point + `
function call(use: () => int32): int32 { return use(); }
export function run(): int32 { const kept = new Point(1, 2); return call(() => kept.x); }
`);
    assert.deepEqual(flow.origins("arrow 1.kept"), ["run.kept"]);
});

test("an interface joins the functions of its classes", () => {
    const flow = flowOf(point + `
interface Sink { put(this: mut<this>, p: mut<Point>): void; }
class Left implements Sink { n: int32; constructor() { this.n = 1; } put(this: mut<Left>, p: mut<Point>): void { p.x = 1; this.n = 2; } }
class Right implements Sink { constructor() {} put(this: mut<Right>, p: mut<Point>): void {} }
function use(sink: mut<Sink>, q: mut<Point>): void { sink.put(q); }
export function run(): void {
    let one = new Point(1, 2);
    let left: Sink = new Left(); use(left, one);
    let right: Sink = new Right(); use(right, one);
}
`);
    assert.deepEqual(flow.origins("Left.put.p"), ["Right.put.p", "run.one", "use.q"]);
    assert.ok(flow.uses("view Sink").includes("Left.put.this"));
    assert.ok(flow.uses("view Sink").includes("Right.put.this"));
    assert.deepEqual(flow.facts("Left.put.this"), ["changed"]);
});

test("a release lends the value to its hook, also from inside another value", () => {
    const flow = flowOf(`
class File { n: int32; constructor() { this.n = 1; } @drop drop(this: mut<File>): void { this.n = 0; } }
class Box { readonly file: File; constructor() { this.file = new File(); } }
@reference class Far { readonly file: File; constructor() { this.file = new File(); } }
export function run(): void { const direct = new File(); const box = new Box(); const far = new Far(); let list: File[] = [new File()]; list.clear(); }
`);
    assert.ok(["run.direct", "run.box", "run.far", "run.list", "released File"].every(name => flow.origins("File.drop.this").includes(name)));
    const near = flow.origins("File.drop.this", false);
    assert.deepEqual(near.filter(name => name.startsWith("run.")), ["run.box", "run.direct"]);
});

test("objects that are compared for identity", () => {
    const flow = flowOf(`
@reference class Node { n: int32; constructor() { this.n = 1; } }
function same(a: Node, b: Node): boolean { return a === b; }
function other(c: Node): int32 { return c.n; }
export function run(): boolean { const x = new Node(); return same(x, x) && other(x) === 1; }
`);
    assert.deepEqual(["same.a", "same.b", "other.c"].map(flow.compared), [true, true, false]);
});

test("operations of a list change it", () => {
    const flow = flowOf(`
function grow(list: mut<int32[]>): void { list.push(1); }
function count(list: int32[]): uint32 { return list.len(); }
export function run(): uint32 { let list: int32[] = []; grow(list); return count(list); }
`);
    assert.deepEqual([flow.changed("grow.list"), flow.changed("count.list")], [true, false]);
});

for (const [name, module, input, mode, source] of [
    ["read", "storage", "Block<int32>", "borrow", "unsafe(() => read(owner, 0))"],
    ["edit", "storage", "mut<Block<int32>>", "mut", "unsafe(() => edit(owner, 0))"],
    ["inspect", "cell", "UnsafeCell<int32>", "borrow", "unsafe(() => inspect(owner))"],
    ["access", "cell", "UnsafeCell<int32>", "mut", "unsafe(() => access(owner))"],
    ["exclusive", "cell", "mut<UnsafeCell<int32>>", "mut", "exclusive(owner)"],
]) test(name + " projects from its first input and follows its storage", () => {
    const carrier = module === "storage" ? "Block" : "UnsafeCell";
    const flow = flowOf(`
import { ${carrier}, ${name} } from "lang:${module}";
import { unsafe } from "lang:unsafe";
export function run(owner: ${input}): int32 {
    let part: ${mode}<int32> = ${source};
    return part;
}`);
    const separate = module === "storage";
    assert.deepEqual(flow.through("run.part"), [separate ? "crossing part" : "part"]);
    assert.deepEqual(flow.origins("run.part"), ["run.owner"]);
    assert.deepEqual(flow.origins("run.part", false), separate ? [] : ["run.owner"]);
});

test("ending a block slot lends its allocated value directly to the element cleanup", () => {
    const flow = flowOf(`
import { Block, end } from "lang:storage";
import { unsafe } from "lang:unsafe";
${file}
export function run(owner: mut<Block<File>>): void { unsafe(() => end(owner, 0)); }
`);
    assert.deepEqual(flow.into("released Block<File>"), []);
    assert.deepEqual(flow.into("released File"), ["crossing part a temporary"]);
    assert.ok(flow.origins("File.drop.this").includes("run.owner"));
    assert.ok(!flow.origins("File.drop.this", false).includes("run.owner"));
});

test("a slice is a loan of a part", () => {
    const flow = flowOf(`
function set(part: mut<Slice<int32>>): void { part[0] = 1; }
function first(part: Slice<int32>): int32 { return part[0]; }
export function run(): int32 {
    let list: int32[] = [1, 2, 3];
    let array: int32[3] = [1, 2, 3];
    let other: int32[3] = [1, 2, 3];
    set(list.slice(1));
    set(array);
    return first(other.slice(1));
}
`);
    assert.deepEqual(flow.origins("set.part"), ["run.array", "run.list"]);
    assert.deepEqual(flow.origins("set.part", false), ["run.array"]);
    assert.deepEqual(["set.part", "first.part", "run.other"].map(flow.changed), [true, false, false]);
});

test("a list owns its elements across lookup, iteration and clear", () => {
    const flow = flowOf(`
class Item { n: int32; constructor() { this.n = 1; } @drop close(this: mut<Item>): void {} }
function read(item: Item): int32 { return item.n; }
function forget(items: mut<Item[]>): void { items.clear(); }
export function run(): int32 {
    let all: Item[] = [new Item()];
    let sum = read(all[0]);
    for (const entry of all) sum += read(entry);
    forget(all);
    return sum;
}
`);
    assert.deepEqual(flow.origins("read.item"), ["run.all", "run.entry"]);
    assert.deepEqual(flow.origins("read.item", false), ["run.entry"]);
    assert.equal(flow.changed("forget.items"), true);
    assert.ok(flow.origins("Item.close.this").includes("forget.items"));
    assert.ok(!flow.origins("Item.close.this", false).includes("forget.items"));
});

// One for each operation that makes an edge without a place (part 0, "Loans of a program"): the program, and the edges that go to a node.
const file = "class File { n: int32; constructor() { this.n = 1; } @drop drop(this: mut<File>): void { this.n = 0; } }\n";
const sink = "interface Sink { put(p: mut<Point>): mut<Point, p>; }\nclass Left implements Sink { constructor() {} put(p: mut<Point>): mut<Point, p> { return p; } }\n";
const edges = [
    ["an input of a function",
        "function set(p: mut<Point>): void { p.x = 1; } export function run(q: mut<Point>): void { set(q); }",
        { "set.p": ["same a temporary"] }],
    ["a result of a function",
        "function pick(p: mut<Point>): mut<Point> { return p; } export function run(q: mut<Point>): void { let r: mut<Point> = pick(q); r.x = 1; }",
        { pick: ["same a temporary"] }],
    ["a move of a loan into a field",
        "class Editor { p: mut<Point, p>; constructor(p: mut<Point>) { this.p = p; } } export function run(q: mut<Point>): void { const e = new Editor(q); }",
        { "Editor#p": ["same a temporary"] }],
    ["a copy of a loan from a field",
        "class View { readonly text: borrow<Point, text>; constructor(text: Point) { this.text = text; } } function read(p: Point): int32 { return p.x; } export function run(q: Point): int32 { const v = new View(q); return read(v.text); }",
        { "View#text": ["same a temporary"] }],
    ["a function that is a value",
        "function named(p: mut<Point>): mut<Point> { return p; } export function run(q: mut<Point>): void { const f = named; f(q).x = 1; }",
        {
        "input (mut<Point>) => mut<Point>": ["same a temporary", "same named.p"], "named.p": ["same input (mut<Point>) => mut<Point>"],
        "result (mut<Point>) => mut<Point>": ["same named"], named: ["same a temporary", "same result (mut<Point>) => mut<Point>"] }],
    ["a capture of a loan",
        "function call(f: () => int32): int32 { return f(); } export function run(q: Point): int32 { return call(() => q.x); }",
        { "arrow 1.q": ["same a temporary"] }],
    ["a value of an interface that lends its object",
        sink + "function use(s: Sink, p: mut<Point>): void { s.put(p).x = 1; } export function run(left: Left, q: mut<Point>): void { use(left, q); }",
        { "view Sink": ["same a temporary"], "Left.put.this": ["same a temporary"] }],
    ["an operation that releases elements",
        file + "export function run(files: mut<File[]>): void { files.clear(); }",
        { "released File[]": ["same a temporary"], "released File": ["crossing part released File[]"] }],
    ["the hook of a type",
        file + "export function run(): void { const f = new File(); }",
        { "File.drop.this": ["same released File"] }],
    ["a release of a field",
        file + "class Box { readonly file: File; constructor() { this.file = new File(); } } export function run(): void { const b = new Box(); }",
        { "released File": ["part released Box"] }],
    ["a release of a field of a shared object",
        file + "@reference class Far { readonly file: File; constructor() { this.file = new File(); } } export function run(): void { const b = new Far(); }",
        { "released File": ["crossing part released Far"] }],
    ["a release of an inline cell payload",
        'import { enclose } from "lang:cell";' + file + "export function run(): void { const cell = enclose<File>(new File()); }",
        { "released File": ["part released UnsafeCell<File>"] }],
    ["a release of the elements of an array",
        file + "export function run(): void { const b: File[2] = [new File(), new File()]; }",
        { "released File": ["part released File[2]"] }],
    ["a release of an arm",
        file + "export function run(c: boolean): void { const b: File | null = c ? new File() : null; }",
        { "released File": ["part released File | null"] }],
    ["a release of list elements",
        file + "export function run(): void { const b: File[] = [new File()]; }",
        { "released File": ["crossing part released File[]"] }],
    ["a release of a capture",
        file + "function read(f: File): int32 { return f.n; } export function run(): int32 { const kept = new File(); const f = move((): int32 => read(kept)); return f(); }",
        { "released File": ["part arrow 1.kept"] }],
];
for (const [name, text, expected] of edges) test("an edge without a place: " + name, () => {
    const flow = flowOf(point + text);
    assert.deepEqual(Object.fromEntries(Object.keys(expected).map(to => [to, flow.into(to)])), expected);
});

// The result of the operation goes through temporaries, so what counts is the only edge on the way that begins a new loan.
const parts = [
    ["a slice of a list",
        "export function run(list: mut<int32[]>): void { let part: mut<Slice<int32>> = list.slice(1); part[0] = 1; }",
        { "run.part": ["crossing part"] }],
    ["a slice of an array",
        "export function run(list: mut<int32[4]>): void { let part: mut<Slice<int32>> = list.slice(1); part[0] = 1; }",
        { "run.part": ["part"] }],
    ["the halves of a list",
        "export function run(list: mut<int32[]>): void { let [low, high]: mut<Slice<int32>> = list.split(1); low[0] = high[0]; }",
        { "run.low": ["crossing part"], "run.high": ["crossing part"] }],
    ["the halves of an array",
        "export function run(list: mut<int32[4]>): void { let [low, high]: mut<Slice<int32>> = list.split(1); low[0] = high[0]; }",
        { "run.low": ["part"], "run.high": ["part"] }],
];
for (const [name, text, expected] of parts) test("an operation that lends a part: " + name, () => {
    const flow = flowOf(text);
    assert.deepEqual(Object.fromEntries(Object.keys(expected).map(to => [to, flow.through(to)])), expected);
});

test("code outside gets and gives the same loan", () => {
    const flow = flowOf("import { pass } from \"./native.js\";\nfunction set(n: mut<int32>): void { n = 1; } export function run(n: mut<int32>): void { set(pass(n)); }",
        "export declare function pass(n: mut<int32>): mut<int32>;");
    assert.deepEqual(flow.into("outside"), ["same a temporary"]);
    assert.ok(flow.origins("set.n").includes("outside"));
});

test("a value of an interface that has its object itself has a mark and no edge", () => {
    const owner = flowOf(point + file + sink.replace("class Left implements Sink {", "class Left implements Sink { readonly file: File;").replace("constructor() {}", "constructor() { this.file = new File(); }")
        + "export function run(q: mut<Point>): void { const s: Sink = new Left(); s.put(q).x = 1; }");
    assert.equal(owner.owned("view Sink"), true);
    assert.deepEqual(owner.origins("view Sink"), []);
    assert.deepEqual(owner.into("released Left"), ["crossing part released Sink"]);
    const lent = flowOf(point + sink + "function use(s: Sink): void {} export function run(left: Left): void { use(left); }");
    assert.equal(lent.owned("view Sink"), false);
});

test("a view has the mark and an edge if one value lends its object and another one has it", () => {
    const flow = flowOf(point + `
interface Pick { pick(p: mut<Point>): mut<int32, p>; }
class Reader implements Pick { constructor() {} pick(p: mut<Point>): mut<int32, p> { return p.y; } }
function put(n: mut<int32>, v: int32): void { n = v; }
function send(d: Pick, p: mut<Point>): void { put(d.pick(p), 8); }
export function run(): int32 {
    let p = new Point(1, 2); let q = new Point(3, 4); let d = new Reader();
    const other: Pick = new Reader();
    send(d, p); send(other, q);
    return p.y * 10 + q.y;
}
`);
    assert.equal(flow.owned("view Pick"), true);
    assert.deepEqual(flow.origins("view Pick"), ["run.d"]);
    assert.deepEqual(flow.origins("put.n").filter(name => name.startsWith("run.")), ["run.p", "run.q"]);
});

// `run` is looked at. Slots have their names, and a slot without one is left out.
function sourcesOf(text) {
    const program = compile(text);
    const body = range(api.bodyCount(program)).find(i => api.bodyText(program, i) === "run");
    const sources = api.loanSources(program, body), slots = new Map();
    for (const slot of range(api.slotCount(program, body))) {
        const name = api.slotText(program, body, slot);
        if (name !== null) slots.set(name, slot);
    }
    const last = api.lastUses(program, sources, body);
    return {
        of: name => [...slots].filter(([, slot]) => api.refers(sources, slots.get(name), slot)).map(([other]) => other).sort(),
        last: name => { assert.ok(slots.has(name), name); return api.value(last, slots.get(name)); },
        finalCopy: name => { assert.ok(slots.has(name), name); return api.finalCopy(program, sources, body, slots.get(name)); },
        size: name => api.blockSize(program, body, slots.get(name)),
    };
}

test("a loan in a slot refers to the storage of every loan that can be in it", () => {
    const run = sourcesOf(point + `
class View { readonly text: borrow<Point, text>; constructor(text: Point) { this.text = text; } }
function first(a: Point, b: Point): borrow<Point, a> { return a; }
function either(a: Point, b: Point): borrow<Point, a | b> { return a; }
export function run(given: Point): int32 {
    const one = new Point(1, 2);
    const two = new Point(3, 4);
    const a: borrow<Point> = first(one, two);
    const b: borrow<Point> = either(one, two);
    const c = new View(two);
    const d: borrow<Point> = c.text;
    const e: borrow<Point> = first(given, one);
    const f = one.x;
    return a.x + b.x + d.x + e.x + f;
}
`);
    assert.deepEqual(["a", "b", "c", "d", "e", "one", "f"].map(run.of), [["one"], ["one", "two"], ["two"], ["two"], ["given"], [], []]);
});

test("a call can put a loan into what it may change", () => {
    const run = sourcesOf(`
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(): uint32 {
    const one = "a";
    const two = "b";
    const other = "c";
    let list: View[] = [new View(one)];
    list.push(new View(two));
    let plain: string[] = [];
    plain.push(other.clone());
    return list.len() + plain.len();
}
`);
    // A list that is lent for change also names itself.
    assert.deepEqual([run.of("list"), run.of("plain")], [["list", "one", "two"], []]);
});

const alias = body => `
class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
class Adder { list: mut<View[], list>; constructor(list: mut<View[]>) { this.list = list; } }
function same(list: mut<View[]>): mut<View[]> { return list; }
function look(text: string): void {}
export function run(): void {
    const one = "a";
    const two = "b";
    const other = "c";
    const plain = new View(other);
    ${body}
    look("end");
}
`;
const aliases = {
    "a named loan of a list": "let kept: View[] = [new View(one)]; { let loan: mut<View[]> = kept; loan.push(new View(two)); } look(kept[1].text);",
    "a loan of a loan": "let kept: View[] = [new View(one)]; { let first: mut<View[]> = kept; let loan: mut<View[]> = first; loan.push(new View(two)); } look(kept[1].text);",
    "a named loan of a variable": "let kept = new View(one); { let loan: mut<View> = kept; loan = new View(two); } look(kept.text);",
    "a named loan of an arm": "let kept: View | null = new View(one); if (kept !== null) { let loan: mut<View> = kept; loan = new View(two); } look(kept === null ? \"\" : kept.text);",
    "the result of a call": "let kept: View[] = [new View(one)]; same(kept).push(new View(two)); look(kept[1].text);",
    "a named result of a call": "let kept: View[] = [new View(one)]; { let loan: mut<View[]> = same(kept); loan.push(new View(two)); } look(kept[1].text);",
    "a field of an object": "let kept: View[] = [new View(one)]; { let loan = new Adder(kept); loan.list.push(new View(two)); } look(kept[1].text);",
};
for (const [name, body] of Object.entries(aliases)) test("what is put in through a loan for change: " + name, () => {
    const run = sourcesOf(alias(body));
    const found = run.of("kept");
    assert.deepEqual(found.filter(slot => slot === "one" || slot === "two" || slot === "other"), ["one", "two"]);
    // Both are used by the last read of `kept`, and `other` is not used after its own loan.
    assert.equal(run.last("one"), run.last("kept"));
    assert.equal(run.last("two"), run.last("kept"));
    assert.ok(run.last("other") < run.last("two"));
});

test("the last use of a slot is the last use of a loan of it", () => {
    const run = sourcesOf(point + `
function first(a: Point): borrow<Point> { return a; }
function look(n: int32): void {}
export function run(count: int32): void {
    const early = new Point(1, 2);
    const late = new Point(3, 4);
    const loop = new Point(5, 6);
    const never = new Point(7, 8);
    look(early.x);
    const loan: borrow<Point> = first(late);
    for (let i: int32 = 0; i < count; i += 1) look(loop.x);
    look(loan.x);
    look(1);
}
`);
    const [early, late, loop] = ["early", "late", "loop"].map(run.last);
    assert.ok(early > 0 && early < loop && loop < late && late < run.size("late"), String([early, late, loop, run.size("late")]));
    assert.equal(run.last("loan"), late);
    assert.ok(run.last("never") < early);
});

test("a release that reads a loan is a use at the end of the scope", () => {
    const run = sourcesOf(`
class Seen { readonly n: borrow<int32, n>; constructor(n: int32) { this.n = n; } @drop drop(this: mut<Seen>): void { const last = this.n; } }
export function run(): void { let total: int32 = 1; const other: int32 = 2; const seen = new Seen(total); const next = other; }
`);
    assert.ok(run.last("total") > run.size("total"));
    assert.ok(run.last("other") <= run.size("other"));
});

test("widening a loan preserves its origin through both calls, an owner and absence add no loan", () => {
    const flow = flowOf(`
function give(value: string): borrow<string | null, value> { return value; }
function pass(value: string): borrow<string | null, value> { return give(value); }
export function read(input: string): borrow<string | null, input> { return pass(input); }
export function none(input: string): borrow<string | null, input> { return null; }
export function own(input: string): string | null { return input; }
`);
    assert.deepEqual(flow.origins("read"), ["give", "give.value", "pass", "pass.value", "read.input"]);
    assert.deepEqual(flow.origins("none"), []);
    assert.deepEqual(flow.origins("own"), []);
});

test("an interface supplied only by the entry has its loan inputs and results outside", () => {
    const flow = flowOf(point + `
interface Sink { put(p: mut<Point>): mut<Point, p>; }
function use(p: mut<Point>): void { p.y = 2; }
export function run(s: Sink, p: mut<Point>): void { use(s.put(p)); }`);
    assert.ok(flow.origins("outside").includes("run.p"));
    assert.ok(flow.origins("use.p").includes("outside"));
});

test("a call through a local or supplied interface has both sources", () => {
    const flow = flowOf(point + sink + `
function use(p: mut<Point>): void { p.y = 2; }
function send(s: Sink, p: mut<Point>): void { use(s.put(p)); }
export function run(s: Sink, p: mut<Point>): void { send(s, p); send(new Left(), p); }`);
    assert.ok(flow.origins("outside").includes("send.p"));
    assert.ok(flow.origins("use.p").includes("outside"));
    assert.ok(flow.origins("use.p").includes("Left.put"));
});

test("a function in an incoming or outgoing value has the outside loan convention", () => {
    const take = flowOf(point + `
export function run(f: (p: mut<Point>) => mut<Point>): void {}`);
    const give = flowOf(point + `
function named(p: mut<Point>): mut<Point> { return p; }
export function run(): (p: mut<Point>) => mut<Point> { return named; }`);
    const nested = flowOf(point + `
export function run(call: (f: (p: mut<Point>) => mut<Point>) => void): void {}`);
    for (const flow of [take, give, nested]) {
        for (const side of ["input", "result"]) {
            const node = side + " (mut<Point>) => mut<Point>";
            assert.ok(flow.into(node).includes("same outside"));
            assert.ok(flow.into("outside").includes("same " + node));
        }
    }
    assert.ok(give.origins("named.p").includes("outside"));
});

test("the last operation of a slot distinguishes reads in the same statement and includes its loans", () => {
    function last(body) {
        const sample = `
function pair(left: owned<string>, right: string): string { return left + right; }
function other(left: string, right: owned<string>): string { return left + right; }
export function run(next: owned<string | null>, use: boolean): string {
    if (next === null) return "";
    ${body}
}`;
        return sourcesOf(sample).finalCopy("next");
    }
    assert.equal(last('if (use) return next; return "";'), 1);
    assert.equal(last("return next + next;"), 2);
    assert.equal(last("return pair(next, next);"), 0);
    assert.equal(last("return other(next, next);"), 0);
    assert.equal(last('let text = ""; while (use) { text = next; break; } return text;'), 0);
    assert.equal(last('try { return next; } finally { if (use) throw new Error("late"); }'), 0);
});
