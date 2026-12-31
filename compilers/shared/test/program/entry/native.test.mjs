import { withDriver } from "./executor.mjs";
import { outsideSlots } from "./outside-slots.mjs";
import { nativeReleaseTests } from "./native-releases.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "../../cases/current.mjs";
import { projectOf, readCases } from "../../cases/read.mjs";
import { compileClient, inlineDeclarations } from "../build.mjs";

let api, slow;
before(async () => {
    api = await compileClient("test/program/entry/native.tsonic.ts", { roots: ["src/index.ts"] });
    slow = await compileClient("test/program/entry/slow.tsonic.ts", { roots: ["src/index.ts"] });
});

const range = count => Array.from({ length: count }, (_, i) => i);

function assemble(text, { client = api, native = null, named = [], library = false } = {}) {
    const project = client.createProject(!library);
    client.limitSource(project, 10, 1000000, 100000, 100);
    client.limitAnalysis(project, 128, 100000000, 1000);
    client.limitEvaluation(project, 10000, 128, 100000);
    client.beginAutoImports(project, "app", "tsonic.json", 0, 100);
    client.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    client.addModule(project, "app", "entry.ts", Buffer.from(text));
    if (native !== null) {
        client.addModule(project, "app", "native.ts", Buffer.from(inlineDeclarations(native, named)));
    }
    client.addRoot(project, "app", "entry.ts");
    const result = client.checkSource(project);
    assert.deepEqual(
        [...result.diagnostics].map(row => [row.code, row.site.line, row.site.column, row.reason]),
        [],
    );
    assert.ok(result.assembly, JSON.stringify([result.issue, result.limit]));
    return result.assembly;
}

function compile(text, options) {
    return assemble(text, options).program;
}

// The number of a body by its name. The arrows are `arrow 1` and so on.
function bodiesOf(program) {
    let arrows = 0;
    return new Map(
        range(api.bodyCount(program)).map(body => [api.bodyText(program, body) ?? "arrow " + (arrows += 1), body]),
    );
}
const typesOf = program =>
    new Map(
        range(api.typeCount(program))
            .map(type => [api.typeText(program, type), type])
            .filter(([text]) => text !== null),
    );
const at = (names, name) => {
    assert.ok(names.has(name), name + " in " + [...names.keys()].join("; "));
    return names.get(name);
};

// The names of the bodies and of the types whose release comes to the thing.
function reaching(program, reached) {
    return {
        bodies: [...bodiesOf(program)]
            .filter(([, body]) => api.bodyReaches(reached, body))
            .map(([name]) => name)
            .sort(),
        value: name => api.valueReaches(reached, at(typesOf(program), name)),
        requirement: (name, slot) => api.requirementReaches(program, reached, at(typesOf(program), name), slot),
        release: name => api.releaseReaches(reached, at(typesOf(program), name)),
    };
}

// Whether what the operations of these kinds make stays in the body, in their order.
function madeIn(program, name) {
    const body = at(bodiesOf(program), name),
        marks = api.stays(program, body);
    return range(api.operationCount(program, body))
        .filter(row => ["arrow", "interface"].includes(api.makes(program, body, row)))
        .map(row => (api.marked(marks, row) ? "inside" : "out"));
}

// For each call of a task or a sequence in the body whether the frame lies in that of the body.
function framesIn(program, name) {
    const body = at(bodiesOf(program), name),
        frames = api.frames(program);
    return range(api.operationCount(program, body))
        .filter(
            row =>
                api.makes(program, body, row) === "call" &&
                /^(Task|Sequence|AsyncSequence)</.test(api.madeType(program, body, row)),
        )
        .map(row => api.frameInside(frames, body, row));
}

test("a body starts a task if it calls or releases what does", () => {
    const program = compile(`
class Person { name: string; constructor(name: string) { this.name = name; } }
class Job { task: Task<void>; constructor(task: owned<Task<void>>) { this.task = move(task); } }
class Row { n: int32; constructor() { this.n = 1; } }
async function step(): Task<void> { }
function nameOf(p: Person): string { return p.name; }
async function load(p: Person): Task<string> { return nameOf(p); }
function each(list: Person[], f: (p: Person) => void): void { for (const p of list) f(p); }
function start(): Job { return new Job(step()); }
function drop(job: owned<Job>): void { }
function clear(jobs: mut<Job[]>): void { jobs.clear(); }
function plain(): int32 { const row = new Row(); return row.n; }
export function main(): void {
    const p = new Person("a");
    each([new Person("b")], q => { nameOf(q); });
    const task = load(p);
    drop(start());
    let jobs: Job[] = [];
    clear(jobs);
    plain();
}
`);
    const found = reaching(program, api.startsTask(program));
    for (const name of ["step", "load", "start", "drop", "clear", "main"]) {
        assert.ok(found.bodies.includes(name), name);
    }
    for (const name of ["nameOf", "plain", "each"]) {
        assert.ok(!found.bodies.includes(name), name);
    }
    assert.deepEqual(["Job", "Row", "Person"].map(found.release), [true, false, false]);
});

test("a call that finds its function in a value reaches what the program puts there", () => {
    const program = compile(`
async function step(): Task<void> { }
interface Shape { area(): int32; draw(): void; }
class Square implements Shape { constructor() { } area(): int32 { return 1; } draw(): void { const task = step(); } }
class Plain implements Shape { constructor() { } area(): int32 { return 2; } draw(): void { } }
function begins(n: int32): int32 { const task = step(); return n; }
function twice(n: int32): int32 { return n + n; }
function calm(f: (a: int32, b: int32) => int32): int32 { return f(1, 2); }
function busy(f: (n: int32) => int32): int32 { return f(1); }
function area(shape: Shape): int32 { return shape.area(); }
function draw(shape: Shape): void { shape.draw(); }
function apply(text: string, rewrite: (s: string) => string): string { return rewrite(text); }
function rewrites(text: string): string { return apply(text, m => "b"); }
function keeps(rows: mut<((n: int32) => int32)[]>): void { rows.push(twice); }
function ends(f: owned<() => boolean>): void { }
function drops(f: owned<(b: boolean) => boolean>): void { }
export function main(): void {
    calm((a, b) => a + b);
    busy(twice);
    busy(begins);
    area(new Square());
    draw(new Plain());
    let rows: ((n: int32) => int32)[] = [];
    keeps(rows);
    rewrites("a");
    ends(() => true);
    drops(b => b);
}
`);
    const found = reaching(program, api.startsTask(program));
    for (const name of ["begins", "busy", "draw", "main"]) {
        assert.ok(found.bodies.includes(name), name);
    }
    for (const name of ["twice", "calm", "area", "apply", "rewrites", "keeps", "ends", "drops"]) {
        assert.ok(!found.bodies.includes(name), name);
    }
    assert.deepEqual([found.value("(int32, int32) => int32"), found.value("(int32) => int32")], [false, true]);
    assert.deepEqual(
        [0, 1].map(slot => found.requirement("Shape", slot)),
        [false, true],
    );
});

test("a function that code outside of the program can give can do everything", () => {
    const text = `
class Row { run: (n: int32) => void; constructor(run: owned<(n: int32) => void>) { this.run = move(run); } }
export function given(row: Row): void { row.run(1); }
export function gives(): (f: (b: boolean) => void) => void { return f => { f(true); }; }
export function own(): int32 { const f = (n: int32): int32 => n; return f(1); }
`;
    const program = compile(text, { library: true });
    const found = reaching(program, api.startsTask(program));
    assert.deepEqual(
        ["given", "gives", "own"].map(name => found.bodies.includes(name)),
        [true, false, false],
    );
    assert.deepEqual(["(int32) => void", "(boolean) => void", "(int32) => int32"].map(found.value), [
        true,
        true,
        false,
    ]);
});

test("a target says what it does not have yet, with the place in the source", () => {
    const text = "function first(): void { }\nexport function main(): void { first(); }";
    const program = compile(text),
        row = api.refused(program, at(bodiesOf(program), "first"));
    assert.deepEqual(
        [row.code, row.message],
        ["MOJO_UNSUPPORTED", "This target does not have it yet: a weak reference"],
    );
    assert.deepEqual([row.site.instance, row.site.source, row.site.start], ["app", "entry.ts", 0]);
});

test("the release inside a call reaches the constants used by its hook", () => {
    const program = compile(
        `
class Item { @drop end(this: mut<Item>): void { const name = "marked"; } }
class Bag {
    items: Item[];
    constructor() { this.items = []; }
    drain(this: mut<Bag>): void { this.items.clear(); }
}
export function clear(items: mut<Item[]>): void { items.clear(); }
export function empty(bag: mut<Bag>): void { bag.drain(); }
export function count(items: Item[]): uint32 { return items.len(); }
`,
        { library: true },
    );
    const found = reaching(program, api.usesText(program, "marked"));
    assert.ok(found.bodies.includes("clear"));
    assert.ok(found.bodies.includes("empty"));
    assert.ok(!found.bodies.includes("count"));
});

test("a constant is read directly, through a constant that contains it and through a call", () => {
    const program = compile(`
const rows: string[2] = ["marked", "other"];
function direct(): string { return "marked"; }
function other(): string { return "other"; }
function element(at: uint32): string { return rows[at]; }
function calls(): string { return direct(); }
export function main(): void { other(); element(0); calls(); }
`);
    const found = reaching(program, api.usesText(program, "marked"));
    assert.deepEqual(found.bodies, ["calls", "direct", "element", "main"]);
});

const free = { fails: false, thread: "any", requires: "nothing" };

nativeReleaseTests(
    () => api,
    () => slow,
    compile,
    free,
    reaching,
    differences,
);

test("an arrow stays in its function if no value of it leaves", () => {
    const program = compile(
        `
function use(f: (n: int32) => int32): int32 { return f(1); }
function keep(f: owned<(n: int32) => int32>): int32 { return f(1); }
export function local(base: int32): int32 { const f = (n: int32): int32 => n + base; return use(f) + f(2); }
export function given(base: int32): (n: int32) => int32 { return n => n + base; }
export function named(base: int32): (n: int32) => int32 { const f = (n: int32): int32 => n + base; return move(f); }
export function passed(base: int32): int32 { return keep(n => n + base); }
export function field(base: int32): void { const row = { f: (n: int32): int32 => n + base }; }
export function round(rows: int32[]): int32 { let sum = 0; for (const n of rows) { const g = (k: int32): int32 => k + n; sum += use(g); } return sum; }
export function last(rows: int32[]): int32 { let f = (k: int32): int32 => k; for (const n of rows) { const m: int32 = n; f = move((k: int32): int32 => k + m); } return use(f); }
`,
        { library: true },
    );
    const found = Object.fromEntries(
        ["local", "given", "named", "passed", "field", "round", "last"].map(name => [name, madeIn(program, name)]),
    );
    assert.deepEqual(found, {
        local: ["inside"],
        given: ["out"],
        named: ["out"],
        passed: ["out"],
        field: ["out"],
        round: ["inside"],
        last: ["inside", "out"],
    });
});

test("an object behind an interface stays in its function if no value of it leaves", () => {
    const program = compile(
        `
interface Counter { next(this: mut<this>): int32; }
class Up implements Counter { n: int32; constructor() { this.n = 0; } next(this: mut<Up>): int32 { this.n += 1; return this.n; } }
export function local(): int32 { let c: Counter = new Up(); return c.next() + c.next(); }
export function given(): Counter { return new Up(); }
`,
        { library: true },
    );
    assert.deepEqual([madeIn(program, "local"), madeIn(program, "given")], [["inside"], ["out"]]);
});

test("the frame of a task lies in the caller if nothing waits before its own await", () => {
    const program = compile(
        `
async function step(): Task<int32> { return 1; }
export async function direct(): Task<int32> { return await step(); }
export async function named(): Task<int32> { const t = step(); const n = 1 + 2; return n + await move(t); }
export async function both(): Task<int32> { const a = step(); const b = step(); const n = await move(b); return n + await move(a); }
export async function given(): Task<int32> { const t = step(); return await hold(move(t)); }
async function hold(t: owned<Task<int32>>): Task<int32> { return await move(t); }
export async function chosen(first: boolean): Task<int32> { let t = step(); if (first) t = step(); return await move(t); }
export async function rounds(count: owned<int32>): Task<int32> { let sum = 0; for (let i = 0; i < count; i += 1) { const n = await step(); sum += n; } return sum; }
export async function walk(n: owned<int32>): Task<int32> { return n === 0 ? 0 : 1 + await walk(n - 1); }
export function outside(): Task<int32> { return step(); }
`,
        { library: true },
    );
    const found = Object.fromEntries(
        ["direct", "named", "both", "given", "chosen", "rounds", "walk", "outside"].map(name => [
            name,
            framesIn(program, name),
        ]),
    );
    assert.deepEqual(found, {
        direct: [true],
        named: [true],
        both: [false, true],
        given: [false, true],
        chosen: [false, false],
        rounds: [true],
        walk: [false],
        outside: [false],
    });
    const bodies = bodiesOf(program),
        frames = api.frames(program);
    assert.notEqual(api.frameCircle(frames, bodies.get("walk")), null);
    assert.equal(api.frameCircle(frames, bodies.get("direct")), null);
    assert.notEqual(api.maker(program, bodies.get("named"), "t"), null);
    assert.equal(api.maker(program, bodies.get("chosen"), "t"), null);
    assert.equal(api.maker(program, bodies.get("hold"), "t"), null);
});

test("the frame of a sequence lies in the caller also if the loop waits", () => {
    const program = compile(
        `
async function step(): Task<void> { }
function* count(): Sequence<int32> { yield 1; yield 2; }
export async function sum(): Task<int32> { let sum = 0; for (const n of count()) { await step(); sum += n; } return sum; }
export function* more(): Sequence<int32> { yield* count(); }
`,
        { library: true },
    );
    assert.deepEqual([framesIn(program, "sum"), framesIn(program, "more")], [[true, true], [true]]);
});

test("a finalizer saves the pending error in a separate owned local", () => {
    const program = compile(
        `export function run(): void {
        try { throw new Error("body"); } finally { throw new Error("end"); }
    }`,
        { library: true },
    );
    assert.equal(api.savedError(program, bodiesOf(program).get("run")), true);
});

test("what the place of a loan needs lives as long as the loan in a temporary", () => {
    const program = compile(
        `
class Point { x: int32; constructor() { this.x = 1; } }
async function step(): Task<int32> { return 1; }
function points(): Point[] { return [new Point(), new Point()]; }
function add(a: Point, b: int32): int32 { return a.x + b; }
export async function run(at: owned<uint32>): Task<int32> { return add(points()[at], await step()); }
`,
        { library: true },
    );
    const run = bodiesOf(program).get("run");
    assert.equal(api.livingLoans(program, run) > 0, true);
    assert.equal(api.lostPlaces(program, run), 0);
});

test("a library with only type exports has no native entry", () => {
    const assembly = assemble("export type Count = uint32;", { library: true });
    assert.equal(api.selectedEntries(assembly, null), null);
});

// A library may export distinct instances under one spelling. Exercise every
// entry separately when those choices cannot form one native boundary.
function selections(assembly) {
    const all = api.selectedEntries(assembly, null);
    if (all !== null) {
        return [all];
    }
    return range(api.entryCount(assembly.program)).map(id => api.selectedEntries(assembly, id));
}

test("each overload can be selected by id even when their public names coincide", () => {
    const assembly = assemble(
        `
export function pick(n: int32): int32 { return n; }
export function pick(s: string): string { return s; }
`,
        { library: true },
    );
    assert.equal(api.selectedEntries(assembly, null), null);
    const entries = selections(assembly);
    assert.equal(entries.length, 2);
    for (const entry of entries) {
        assert.ok(entry);
    }
});

test("an owner of a list crosses threads only through code outside of the program", () => {
    const native = "export declare function send(f: owned<() => int32>): void;";
    const named = [
        {
            id: "native#send",
            name: "send",
            facts: {
                ...free,
                fails: true,
                inputs: [{ keeps: true, escapes: "no", calls: ["later"], accepts: "native" }],
            },
        },
    ];
    const assembly = assemble(
        `
import { send } from "./native.js";
class Inside { n: int32; constructor() { this.n = 1; } }
class Outside { n: int32; constructor() { this.n = 1; } }
export function main(): void {
    const kept: Inside[] = [new Inside()];
    const sent: Outside[] = [new Outside()];
    send(move(() => sent[0].n));
}
`,
        { native, named },
    );
    const program = assembly.program;
    const owners = api.owners(program, api.selectedEntries(assembly, null)),
        types = typesOf(program);
    assert.deepEqual(
        ["Inside", "Outside"].map(name => api.cross(owners, at(types, name))),
        [false, true],
    );
});

test("a function that a library exports can give an owner to another thread", () => {
    const assembly = assemble(
        `
class Inside { n: int32; constructor() { this.n = 1; } }
export class Outside { n: int32; constructor() { this.n = 1; } }
export function make(): Outside[] { const kept: Inside[] = [new Inside()]; return [new Outside()]; }
`,
        { library: true },
    );
    const program = assembly.program;
    const owners = api.owners(program, api.selectedEntries(assembly, null)),
        types = typesOf(program);
    assert.deepEqual(
        ["Inside", "Outside"].map(name => api.cross(owners, at(types, name))),
        [false, true],
    );
});

test("a type is in a group if a value of it can own another one", () => {
    const assembly = assemble(`
class Point { x: int32; constructor() { this.x = 1; } }
class Node { next: Node[]; constructor() { this.next = []; } }
class Tree { children: Branch[]; constructor() { this.children = []; } }
class Branch { tree: Tree; constructor() { this.tree = new Tree(); } }
class Linked { next: Cell[] | null; constructor() { this.next = null; } }
class Cell { link: Linked; constructor() { this.link = new Linked(); } }
class Child { parent: Point[] | null; constructor() { this.parent = null; } }
class Waiting { next: Task<Waiting> | null; constructor() { this.next = null; } }
interface Shape { size(this: this): int32; }
class Group implements Shape { shapes: Shape[]; constructor() { this.shapes = []; } size(this: Group): int32 { return 1; } }
class Lease { n: int32; constructor() { this.n = 1; } @drop release(this: mut<Lease>): void { this.n = 0; } }
class Leases { lease: Lease; constructor() { this.lease = new Lease(); } }
function chain(f: owned<() => int32>): () => int32 { return move(() => f() + 1); }
export function main(): void {
    new Point(); new Node(); new Tree(); new Cell(); new Child(); new Waiting(); new Leases(); chain(() => 1);
    const shape: Shape = new Group();
}
`);
    const program = assembly.program;
    const selected = api.selectedEntries(assembly, null),
        types = typesOf(program),
        group = name => api.releaseGroup(selected, at(types, name));
    for (const name of ["Node", "Tree", "Linked", "Group", "() => int32"]) {
        assert.notEqual(group(name), null, name);
    }
    for (const name of ["Point", "Child", "Waiting", "Lease", "Leases"]) {
        assert.equal(group(name), null, name);
    }
    assert.equal(group("Tree"), group("Branch"));
    assert.equal(group("Linked"), group("Cell"));
    assert.equal(group("Group"), group("Shape"));
    assert.notEqual(group("Node"), group("Tree"));
    // Without anything of the platform only a hook does something.
    assert.deepEqual(
        ["Lease", "Leases", "Node", "Point"].map(name => api.releases(program, selected, at(types, name))),
        [true, true, false, false],
    );
    assert.deepEqual(
        ["Lease", "Leases"].map(name => [
            api.throwing(selected, at(types, name)),
            api.hookThrowing(selected, at(types, name)),
        ]),
        [
            [false, false],
            [false, false],
        ],
    );
});

test("an interface of the program has a requirement without an id for each function", () => {
    const program = compile(`
interface Shape { size(this: this): int32; name(this: this): string; }
class Box implements Shape { constructor() { } size(this: Box): int32 { return 1; } name(this: Box): string { return "box"; } }
export function main(): void { const shape: Shape = new Box(); shape.size(); }
`);
    const row = range(api.interfaceCount(program)).find(row => api.interfaceName(program, row) === "Shape");
    assert.deepEqual(
        range(api.requirementCount(program, row)).map(slot => api.requirement(program, row, slot)),
        [null, null],
    );
});

test("the graph has one node for each requirement, however many types there are", () => {
    const names = range(128).map(i => "f" + i),
        others = range(20).map(i => `class C${i} { constructor() { } }`);
    const program = compile(`
interface Large { ${names.map(name => `${name}(this: this): int32;`).join(" ")} }
interface Small { g(this: this): int32; }
class Box implements Large, Small { constructor() { } g(this: Box): int32 { return 1; } ${names.map(name => `${name}(this: Box): int32 { return 1; }`).join(" ")} }
${others.join("\n")}
export function main(): void {
    const large: Large = new Box(); large.f127(); const small: Small = new Box(); small.g();
    ${range(20)
        .map(i => `const c${i} = new C${i}();`)
        .join(" ")}
}
`);
    const requirements = range(api.interfaceCount(program)).reduce(
        (sum, row) => sum + api.requirementCount(program, row),
        0,
    );
    assert.equal(requirements, 129);
    assert.equal(
        api.nodeCount(program),
        api.bodyCount(program) + 2 * api.typeCount(program) + api.externalRows(program) + requirements + 1,
    );
});

// Every answer that differs from the second calculation. Each client has its own program of the same case.
function differences(program, other) {
    const found = [],
        started = api.startsTask(program),
        frames = api.frames(program),
        callees = [];
    for (const body of range(api.bodyCount(program))) {
        const name = api.bodyText(program, body) ?? "arrow " + body;
        if (api.lostPlaces(program, body) > 0) {
            found.push(name + " loses the place of a loan");
        }
        if (api.bodyReaches(started, body) !== slow.slowBody(other, body)) {
            found.push(name + " starts a task");
        }
        const stays = api.stays(program, body),
            second = slow.slowStays(other, body);
        for (const row of range(api.operationCount(program, body))) {
            if (api.marked(stays, row) !== slow.marked(second, row)) {
                found.push(`${name} operation ${row} stays`);
            }
            const callee = slow.slowCallee(other, body, row);
            if (callee !== null || api.frameInside(frames, body, row)) {
                callees.push({ body, row, callee, name });
            }
        }
    }
    const reaches = (from, to) => {
        const seen = new Set([from]);
        for (const body of seen) {
            for (const row of callees) {
                if (row.body === body && row.callee !== null) {
                    seen.add(row.callee);
                }
            }
        }
        return seen.has(to);
    };
    for (const { body, row, callee, name } of callees) {
        if (api.frameInside(frames, body, row) !== (callee !== null && !reaches(callee, body))) {
            found.push(`${name} operation ${row} frame`);
        }
    }
    for (const type of range(api.typeCount(program))) {
        if (api.valueReaches(started, type) !== slow.slowValue(other, type)) {
            found.push(`a function ${api.typeText(program, type)}`);
        }
        for (const slot of range(api.requirementsOf(program, type))) {
            if (api.requirementReaches(program, started, type, slot) !== slow.slowRequirement(other, type, slot)) {
                found.push(`${api.typeText(program, type)} at ${slot}`);
            }
        }
        if (api.releaseReaches(started, type) !== slow.slowRelease(other, type)) {
            found.push(`release of ${api.typeText(program, type)}`);
        }
    }
    return found;
}

test("only a producer step can start work in a traversal and scalar slots have no frame", () => {
    const text = `
export function f(a: int32[]): int32 {
    let n: int32 = 0;
    for (const x of a) n = n + x;
    return n;
}`;
    const program = compile(text, { library: true }),
        other = compile(text, { client: slow, library: true });
    const body = at(bodiesOf(program), "f");
    assert.equal(api.bodyReaches(api.startsTask(program), body), false);
    const marks = api.stays(program, body);
    for (const row of range(api.operationCount(program, body))) {
        assert.equal(api.marked(marks, row), false);
    }
    assert.deepEqual(differences(program, other), []);
});

test("the independent search visits the body supplied to a single foreign call", () => {
    const native = "export declare function apply(work: owned<() => int32>): void;";
    const input = { keeps: true, accepts: "native", calls: ["during", "later", "foreign"] };
    const facts = { thread: "any", requires: "nothing", fails: true, reenters: true, inputs: [input] };
    const named = [{ name: "apply", id: "apply", facts }];
    for (const body of ["", "const task = tick();"]) {
        const text = `import { apply } from "./native.ts";
async function tick(): Task<void> {}
export function run(pid: int32): void { apply(move((): int32 => { ${body} return pid; })); }`;
        const options = { native, named, library: true };
        const program = compile(text, options),
            other = compile(text, { ...options, client: slow });
        assert.deepEqual(differences(program, other), []);
    }
});

function exerciseEntries(assembly, project, name) {
    let chosen;
    try {
        chosen = selections(assembly);
    } catch (error) {
        if (!["Missing driver executor", "Missing driver start", "Missing driver frame"].includes(error.message)) {
            throw error;
        }
        const checked = withDriver(api, build(api, project), name);
        return inspectSelection(checked.program, selections(checked));
    }
    inspectSelection(assembly.program, chosen);
}

function inspectSelection(program, entries) {
    for (const entry of entries) {
        api.owners(program, entry);
        api.releases(program, entry, 0);
    }
}

test("the answers for every program of the corpus are those of a second calculation", async () => {
    let programs = 0;
    const wrong = [];
    for (const { name, content } of await readCases()) {
        if (content.accepted === undefined) {
            continue;
        }
        const project = projectOf(content);
        const { assembly } = api.checkSource(build(api, project));
        const program = assembly.program;
        const other = slow.checkSource(build(slow, project)).assembly.program;
        assert.ok(program !== null && other !== null, name);
        programs += 1;
        exerciseEntries(assembly, project, name);
        wrong.push(...differences(program, other).map(text => name + ": " + text));
    }
    console.log(`Compared ${programs} accepted programs, ${wrong.length} differences`);
    assert.deepEqual(wrong.slice(0, 20), []);
    assert.ok(programs > 1000, String(programs));
});

test("an external keeps the source position of its overload including unused declarations", () => {
    const types = ["boolean", "int32", "string"];
    const declarations = prefix => types.map((t, i) => `${prefix}tag(input${i}: ${t}): int32;`).join("\n");
    const native = `${declarations("export declare function ")}
export declare class C { ${declarations("static ")} }`;
    const named = [{ name: "C", id: "owner", facts: { category: "owner", release: "platform" } }];
    for (const prefix of ["", "C."]) {
        for (const type of types) {
            named.push({
                name: `${prefix}tag(${type})`,
                id: "op" + (9 - named.length),
                facts: { ...free, reenters: false, inputs: [{ keeps: false, escapes: "no" }] },
            });
        }
    }
    const program = compile(
        `import { C, tag } from "./native.js";
export function f(): int32 { return tag("x") + C.tag("x"); }`,
        { native, named, library: true },
    );
    assert.deepEqual(
        range(2).map(i => api.externalClass(program, i)),
        [null, "C"],
    );
    assert.deepEqual(
        range(2).map(i => api.nativeParameterName(program, i, 0)),
        ["input2", "input2"],
    );
    assert.deepEqual(
        range(2).map(i => api.externalOverload(program, i)),
        [2, 2],
    );
});

test("external parameter names count the receiver but never invent a constructor input", () => {
    const native = "export declare class File { constructor(path: string); read(offset: int32, count: int32): int32; }";
    const input = { keeps: false, escapes: "no" };
    const named = [
        { name: "File", id: "owner", facts: { category: "owner", release: "platform" } },
        { name: "File.constructor", id: "open", facts: { ...free, reenters: false, inputs: [input] } },
        {
            name: "File.read",
            id: "read",
            facts: { ...free, reenters: false, receiver: { escapes: "no" }, inputs: [input, input] },
        },
    ];
    const program = compile(
        'import { File } from "./native.js"; export function read(): int32 { const f = new File("x"); return f.read(0, 1); }',
        { native, named, library: true },
    );
    assert.equal(api.nativeParameterName(program, 0, 0), "path");
    assert.deepEqual(
        range(3).map(i => api.nativeParameterName(program, 1, i)),
        [null, "offset", "count"],
    );
});

test("only a written alias supplies a name when an omitted input has the same spelling", () => {
    const project = projectOf({
        source: 'import { size } from "files"; type Omitted_0_0 = int32 | null; export function f(): Omitted_0_0 { return size("x"); }',
        maps: [["app", "files", ["sys", "files"]]],
        library: true,
        libraries: [
            {
                instance: "sys",
                module: "files",
                native: "Files",
                content: "1",
                items: [
                    {
                        id: "files.size",
                        name: "size",
                        text: "export declare function size(path: string): int32;",
                        facts: { ...free, inputs: [{}] },
                    },
                ],
                omitted: [
                    {
                        id: "files.open",
                        name: "open",
                        count: 1,
                        reason: "no form",
                        inputs: [{ at: 0, type: "string | null" }],
                    },
                ],
            },
        ],
    });
    const result = api.checkSource(build(api, project));
    assert.ok(result.assembly?.program, JSON.stringify(result.diagnostics));
    const program = result.assembly.program;
    assert.equal(api.aliasesNamed(program, "Omitted_0_0"), 1);
    assert.equal(api.nativeParameterName(program, 0, 0), "path");
});

test("static native members retain their declaring classes without any class layout", () => {
    const native = `export declare class First<T> { private data: T[]; static size(): int32; }
export declare class Second { static size(): int32; }
export declare function size(): int32;`;
    const owner = { category: "owner", release: "platform" },
        operation = { ...free, reenters: false, inputs: [] };
    const named = Object.entries({
        First: owner,
        Second: owner,
        "First.size": operation,
        "Second.size": operation,
        size: operation,
    }).map(([name, facts], index) => ({ name, facts, id: "opaque" + index }));
    const program = compile(
        `import { First, Second, size } from "./native.js";
export function f(): int32 { return First.size() + Second.size() + size(); }`,
        { native, named, library: true },
    );
    assert.equal(api.classLayouts(program), 0);
    assert.deepEqual(
        range(3).map(i => api.externalOverload(program, i)),
        [0, 0, 0],
    );
    assert.deepEqual(
        range(3).map(i => api.externalClass(program, i)),
        ["First", "Second", null],
    );
    assert.deepEqual(
        range(3).map(i => api.externalConstructs(program, i)),
        [false, false, false],
    );
});

test("a static factory keeps its own result even when that result contains its class", () => {
    const native = `export declare class File {
    constructor();
    static open(): File;
    static openTask(): Task<File>;
    size(): int32;
}`;
    const operation = { ...free, reenters: false, inputs: [] };
    const named = Object.entries({
        File: { category: "owner", release: "platform" },
        "File.constructor": operation,
        "File.open": operation,
        "File.openTask": operation,
        "File.size": { ...operation, receiver: { escapes: "no" } },
    }).map(([name, facts], index) => ({ name, facts, id: "opaque" + index }));
    const program = compile(
        `import { File } from "./native.js";
export function f(): Task<File> { const a = new File(); const b = File.open(); a.size(); return File.openTask(); }`,
        { native, named, library: true },
    );
    assert.deepEqual(
        range(4).map(i => api.externalClass(program, i)),
        ["File", "File", "File", "File"],
    );
    assert.deepEqual(
        range(4).map(i => api.externalConstructs(program, i)),
        [true, false, false, false],
    );
    assert.deepEqual(
        range(4).map(i => api.externalResult(program, i)),
        ["File", "File", "int32", "Task<File>"],
    );
});

test("interface slots without calls or deliveries retain closed inputs, results and origins", () => {
    const program = compile(
        `
interface Cell<T> {
    get(): T;
    put(this: mut<this>, value: T): void;
    view(): borrow<T, this>;
    echo(source: T): borrow<T, source>;
}
export function observe(a: Cell<int32>, b: Cell<string>): void {}
`,
        { library: true },
    );
    const types = typesOf(program);
    for (const item of ["int32", "string"]) {
        const receiver = `Cell<${item}>`,
            type = at(types, receiver);
        assert.equal(api.requirementsOf(program, type), 4);
        assert.equal(api.slotInput(program, type, 0, 0), receiver);
        assert.equal(api.slotResult(program, type, 0), item);
        assert.equal(api.slotInput(program, type, 1, 1), item);
        assert.equal(api.slotResult(program, type, 1), "void");
        assert.equal(api.mutableReceiver(program, type, 0), false);
        assert.equal(api.mutableReceiver(program, type, 1), true);
        assert.equal(api.loanOrigin(program, type, 2), null);
        assert.equal(api.loanOrigin(program, type, 3), 0);
    }
});

test("an interface receiver is independent of which implementation is delivered first", () => {
    for (const [first, second] of [
        ["A", "B"],
        ["B", "A"],
    ]) {
        const program = compile(
            `
interface Size { size(): int32; }
class A implements Size { size(): int32 { return 1; } }
class B implements Size { size(): int32 { return 2; } }
export function select(flag: boolean): Size { if (flag) return new ${first}(); return new ${second}(); }
`,
            { library: true },
        );
        const type = at(typesOf(program), "Size");
        assert.equal(api.slotInput(program, type, 0, 0), "Size");
        assert.equal(api.slotResult(program, type, 0), "int32");
    }
});

test("recursive slots and a class used only by a slot have closed layouts", () => {
    const program = compile(
        `
class Item { value: int32; constructor() { this.value = 1; } }
interface Chain<T> { next(): Chain<T>; read(): T; }
export function observe(c: Chain<Item>): void {}
`,
        { library: true },
    );
    const type = at(typesOf(program), "Chain<Item>");
    assert.equal(api.slotResult(program, type, 0), "Chain<Item>");
    assert.equal(api.slotResult(program, type, 1), "Item");
    assert.equal(api.classLayouts(program), 1);
});

test("a library slot keeps its external id and its applied signature", () => {
    const project = projectOf({
        modules: [
            {
                instance: "app",
                module: "entry",
                logical: "entry.ts",
                path: "src/entry.ts",
                text: 'import { Src } from "lib"; export function see(s: Src<string>): void {}',
            },
        ],
        library: true,
        maps: [["app", "lib", ["sys", "lib"]]],
        libraries: [
            {
                instance: "sys",
                module: "lib",
                native: "Lib",
                content: "1",
                items: [
                    {
                        id: "Src",
                        name: "Src",
                        text: "export interface Src<T>",
                        facts: {},
                        members: [{ id: "Src.0", text: "next(this: mut<this>): T;", facts: {} }],
                    },
                ],
            },
        ],
    });
    const result = api.checkSource(build(api, project));
    assert.deepEqual([...result.diagnostics], []);
    const program = result.assembly.program,
        type = at(typesOf(program), "Src<string>");
    assert.equal(api.requirement(program, 0, 0), "Src.0");
    assert.equal(api.slotResult(program, type, 0), "string");
    assert.equal(api.mutableReceiver(program, type, 0), true);
});

outsideSlots(() => api, assemble, typesOf, at);
