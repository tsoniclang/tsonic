// Project each checked departure with and without native storage.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "../../cases/current.mjs";
import { projectOf, readCases } from "../../cases/read.mjs";
import { build as closeBody, compileChecker } from "../../verify/bodies.mjs";
import { compileClient, inlineDeclarations } from "../build.mjs";
import { storageTests } from "./projection.mjs";
import { caseFrame, withCaseDriver } from "../entry/executor.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/ownership/ways.tsonic.ts", { roots: ["src/index.ts"] });
});

const range = count => Array.from({ length: count }, (_, i) => i);

// The source check runs on the original project. Only the selected
// execution plan needs a driver, including for suspended library roots.
function comparePlans(project) {
    const driver = withCaseDriver(api, caseFrame);
    const selected = driver.checkSource(build(driver, project));
    assert.ok(selected.assembly, "driver rejected accepted source");
    driver.comparePlans(selected.assembly);
}

function compile(source, change = project => project) {
    const project = change(projectOf({ source, library: true }));
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    const program = assembly?.program ?? null;
    assert.deepEqual(
        [...diagnostics].map(row => [row.code, row.site.start]),
        [],
    );
    assert.ok(program !== null);
    comparePlans(project);
    return program;
}

storageTests(() => api, compile);

// Count retained end actions over all bodies.
const retained = (program, all) =>
    range(api.bodyCount(program)).reduce((sum, body) => sum + api.retainedCount(program, body, all), 0);

test("a step whose type has nothing to release is left out, except where the target gives the storage back", () => {
    const plain = compile(
        "class Point { x: int32; constructor(x: int32) { this.x = x; } } export function run(): int32 { const p = new Point(1); return p.x; }",
    );
    assert.equal(retained(plain, false), 0);
    assert.ok(retained(plain, true) > 0);
    const hook = compile(
        'import { drop } from "lang:classes"; class Point { x: int32; constructor(x: int32) { this.x = x; } @drop end(this: mut<Point>): void { this.x = 0; } } export function run(): int32 { const p = new Point(1); return p.x; }',
    );
    assert.ok(retained(hook, false) > 0);
});

test("each function without a body has the one link with its id, and two or none are seen", () => {
    const text =
        "export declare function one(): int32; export declare function two(): int32; export declare function three(): int32;";
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(
        project,
        "app",
        "entry.ts",
        Buffer.from(
            'import { one, two, three } from "./native.js"; export function run(): int32 { return one() + two() + three(); }',
        ),
    );
    const facts = { fails: false, thread: "any", requires: "nothing" };
    const source = inlineDeclarations(
        text,
        ["one", "two", "three"].map(name => ({ name, facts })),
    );
    api.addModule(project, "app", "native.ts", Buffer.from(source));
    api.addRoot(project, "app", "entry.ts");
    const { assembly, diagnostics } = api.checkSource(project);
    const program = assembly?.program ?? null;
    assert.deepEqual(
        [...diagnostics].map(row => [row.code, row.site.start, row.reason]),
        [],
    );
    const positions = new Map(range(api.externalCount(program)).map(row => [api.externalName(program, row), row]));
    const links = api.links();
    const id = name => "source:app/native.ts#" + source.indexOf("export declare function " + name);
    for (const text of ["other", id("two"), id("one"), id("two")]) {
        api.addLink(links, text);
    }
    const supply = api.supply(program, links),
        found = name => [api.linkAt(supply, positions.get(name)), api.linkedTwice(supply, positions.get(name))];
    assert.deepEqual(["one", "two", "three"].map(found), [
        [2, false],
        [1, true],
        [null, false],
    ]);
});

test("a failing inner end preserves the handler and outer cleanup in both projections", () => {
    const program = compile(`
import { drop } from "lang:classes";
class Log { @drop close(this: mut<Log>): void {} }
export function run(flag: boolean, task: owned<Task<void>>): int32 {
    const outer = new Log();
    try { const inner = move(task); if (flag) return 1; }
    catch { return 2; }
    return 3;
}
`);
    for (const body of range(api.bodyCount(program))) {
        for (const all of [false, true]) {
            assert.equal(api.wrongIn(program, body, all), null);
        }
        assert.equal(api.individual(program, body), null);
    }
});

test("a failing end after the last field leaves the constructed value to clean up", () => {
    const fromInput = `
class C { a: int32[]; constructor(x: owned<Task<int32>>) { this.a = [1]; } }
export function f(x: owned<Task<int32>>): void { new C(move(x)); }`;
    const fromLocal = `
import { Sequence } from "lang:sequences";
function* g(): Sequence<int32> { try { yield 1; } finally { throw new Error("x"); } }
class C { a: int32[]; constructor() { const x = g(); this.a = [1]; } }
export function run(): void { new C(); }`;
    const fromCall = `
function own(y: owned<int32[]>): int32[] { return move(y); }
class C { a: int32[]; constructor(x: owned<Task<int32>>, y: owned<int32[]>) { this.a = own(move(y)); } }
export function f(x: owned<Task<int32>>, y: owned<int32[]>): void { new C(move(x), move(y)); }`;
    for (const source of [fromInput, fromLocal, fromCall]) {
        const program = compile(source);
        for (const body of range(api.bodyCount(program))) {
            for (const all of [false, true]) {
                assert.equal(api.wrongIn(program, body, all), null);
            }
            assert.equal(api.individual(program, body), null);
        }
    }
});

test("storage requests and protected intervals are bounded by the selected body", () => {
    const program = compile(`
class P { x: int32; constructor(n: int32) { this.x = n; } }
export function empty(): void {}
export function run(flag: boolean, t: owned<Task<void>>): int32 {
    let a = new P(1);
    const b = new P(2);
    if (flag) a = move(b);
    try { if (flag) return a.x; }
    finally { const s = move(t); }
    return 0;
}
`);
    assert.ok(api.bodyCount(program) >= 2);
    for (const body of range(api.bodyCount(program))) {
        assert.equal(api.individual(program, body), null);
        for (const all of [false, true]) {
            assert.equal(api.wrongIn(program, body, all), null);
        }
        for (const past of [api.pastType, api.pastPlace, api.pastParts, api.pastAction]) {
            assert.throws(() => past(program, body), /retained/i);
        }
    }
});

// bodies/coverage checks both public plans for every selected root.
// This oracle also covers unselected bodies and individual proof demands.
test("in every shared case proof actions and flags preserve each departure with and without native storage", async () => {
    const wrong = [];
    let bodies = 0;
    for (const { name, content } of await readCases()) {
        if (content.accepted === undefined) {
            continue;
        }
        const { assembly } = api.checkSource(build(api, projectOf(content)));
        assert.ok(assembly, name);
        const program = assembly.program;
        for (const body of range(api.bodyCount(program))) {
            for (const all of [false, true]) {
                const text = api.wrongIn(program, body, all);
                if (text !== null) {
                    wrong.push(`${name} ${body} ${all}: ${text}`);
                }
                bodies += 1;
            }
            const individual = api.individual(program, body);
            if (individual !== null) {
                wrong.push(`${name} ${body} individual: ${individual}`);
            }
        }
    }
    assert.deepEqual(wrong.slice(0, 20), []);
    assert.ok(bodies > 5000, String(bodies));
});

function checkFailureCase(api, [name, owner, fails, body, helper = ""]) {
    const second =
        name === "changed"
            ? ""
            : `
            function second(): void {
                const ys: Task<void>[] = [start()];
                const g = move((): void => { look(ys); });
                g();
            }`;
    const source = `
            import { later } from "./turn";
            async function start(): Task<void> { try { await later(); } finally { throw new Error("x"); } }
            function look(xs: Task<void>[]): void {}
            ${helper}
            function first(${name === "choice" ? "flag: boolean" : ""}): void {
                const xs: Task<void>[] = [];
                { ${body} }
            }
            ${second}
            export function run(own: boolean): int32 {
                try { ${second ? "if (own) second(); else " : ""}first(${name === "choice" ? "true" : ""}); }
                catch { return 1; }
                return 0;
            }`;
    const { assembly, diagnostics } = api.checkSource(build(api, projectOf({ source, turn: true, library: true })));
    const program = assembly?.program ?? null;
    assert.deepEqual(diagnostics, [], name);
    assert.ok(program, name);
    const ends = [...api.endings(program)];
    const check = (body, variable, failing) => {
        const observed = ends.filter(row => row.body === body && row.owner === variable);
        assert.ok(observed.length > 0, name + " " + body + " " + variable);
        for (const row of observed) {
            assert.equal(row.fails, failing, name + " " + variable);
        }
    };
    check(name === "input" ? "take" : "first", owner, fails);
    if (second) {
        check("second", "g", true);
    }
    if (name === "choice") {
        for (const variable of ["a", "b"]) {
            check("first", variable, false);
        }
    }
}

// Inspect the compiler's release edges here. Immediate cleanup of the waiting task is observed on Mojo.
test("only the precise release of a known function loses the failure edge", () => {
    let checked = 0;
    const local = "(): void => { look(xs); }";
    const bind = `const f = ${local};`;
    const replacement = `let f = ${local};
        let g = move((): void => {
            f();
            const ys: Task<void>[] = [start()];
            f = move((): void => { look(ys); });
        });
        g();`;
    const chain = `${bind} const g = move((): void => { keep(f); }); const h = move((): void => { keep(g); }); h();`;
    for (const row of [
        ["known", "f", false, `${bind} f();`],
        ["constant", "f", false, "const f = plain; f();", "function plain(): void {}"],
        ["nested", "g", false, `${bind} const g = move((): void => { f(); }); g();`],
        ["three", "h", false, chain, "function keep(f: () => void): void {}"],
        [
            "owned",
            "f",
            false,
            "const n: int32[] = [5]; const f = move((): void => { read(n); }); f();",
            "function read(n: int32[]): void {}",
        ],
        ["changed", "g", true, replacement],
        ["choice", "f", true, `const a = ${local}; const b = ${local}; const f = flag ? move(a) : move(b); f();`],
        ["field", "h", true, `const h: Box = { f: ${local} }; h.f();`, "type Box = { f: () => void };"],
        ["list", "fs", true, `const fs: (() => void)[] = [${local}];`],
        ["input", "f", true, `take(${local});`, "function take(f: owned<() => void>): void { f(); }"],
        ["replaced", "f", true, `let f = ${local}; f(); f = ${local}; f();`],
    ]) {
        checkFailureCase(api, row);
        checked += 1;
    }
    assert.equal(checked, 11);
});

function effectsOf(program, name) {
    return [...api.closedEffects(program)]
        .filter(row => row.body === name)
        .map(row => row.fails)
        .sort();
}

function selected(program, name) {
    return [...api.selectedBodies(program, "entry", name)].sort();
}

test("a cleanup-only handler selects the call that lets an error out", () => {
    const program = compile(`
        function signal(): void { throw new Error("again"); }
        import { comptime } from "lang:comptime";
        function release<N extends comptime<uint32>>(x: owned<Task<void>[N]>): void {
            try { const held = move(x); } catch { signal(); }
        }
        export function plain(t: owned<Task<void>[0]>): void { release<0>(move(t)); }
        export function pending(t: owned<Task<void>[1]>): void { release<1>(move(t)); }
        export function direct(t: owned<Task<void>>): void {
            try { const held = move(t); } catch { signal(); }
        }
    `);
    assert.deepEqual(effectsOf(program, "release"), [false, true]);
    for (const name of ["pending", "direct"]) {
        assert.deepEqual(effectsOf(program, name), [true]);
        assert.ok(selected(program, name).includes("signal"));
    }
    assert.deepEqual(effectsOf(program, "plain"), [false]);
    assert.ok(!selected(program, "plain").includes("signal"));
});

test("a call before replacing its callable input keeps the first supplier", () => {
    const program = compile(`
        function second(): void {}
        function first(): void { throw new Error("first"); }
        import { Copy } from "lang:capabilities";
        function through<T extends Copy>(f: owned<() => void>, x: owned<T>): void {
            f();
            f = second;
            f();
        }
        function direct(f: owned<() => void>): void { f(); f = second; f(); }
        export function alarm(): void { through<int32>(first, 2); }
        export function quiet(): void { through<string>(second, "ok"); }
        export function test(): void { direct(first); }
    `);
    assert.deepEqual(effectsOf(program, "alarm"), [true]);
    assert.deepEqual(effectsOf(program, "test"), [true]);
    assert.ok(selected(program, "alarm").includes("first"));
    assert.ok(!selected(program, "quiet").includes("first"));
});

test("one Advance per native traversal, but ordinary calls for a user cursor", () => {
    const program = compile(`
        import { Sequence } from "lang:sequences";
import { operators } from "lang:arithmetic";
class Walk {
    values: borrow<int32[], values>;
    i: uint32;
    constructor(values: int32[]) { this.values = values; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<int32 | null, values> {
        if (this.i === this.values.len()) return null;
        const position = this.i;
        this.i += 1;
        return this.values[position];
    }
}
class Bag {
    items: int32[];
    constructor() { this.items = [1]; }
    [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.items); }
}
        function* steps(): Sequence<int32> { yield 1; }
        export function run(xs: int32[], s: string, bag: Bag): void {
            for (const x of xs) {}
            for (const ch of s) {}
            for (const x of steps()) {}
            for (const x of bag) {}
        }
    `);
    assert.deepEqual(
        [...api.traversals(program)].filter(t => t.body === "run").map(t => t.item),
        ["Element", "Scalar", "Produce"],
    );
    const names = selected(program, "run");
    for (const method of ["iterate", "next"]) {
        assert.ok(names.includes(method), method);
    }
});

test("an unselected signature alone does not demand its native class", () => {
    const edge = "export declare class Holder<T> { private items: T[]; }";
    const content = {
        library: true,
        roots: [["app", "entry"]],
        modules: [
            {
                instance: "app",
                module: "entry",
                logical: "entry.ts",
                text: `
                import { Holder } from "./edge";
                export function discarded(x: Holder<int32>): void {}
                export function run(): int32 { return 42; }`,
            },
            {
                instance: "app",
                module: "edge",
                logical: "edge.ts",
                text: inlineDeclarations(edge, [{ name: "Holder", facts: { category: "owner", release: "platform" } }]),
            },
        ],
    };
    const { assembly, diagnostics } = api.checkSource(build(api, projectOf(content)));
    const program = assembly?.program ?? null;
    assert.deepEqual(
        [...diagnostics].map(d => d.code),
        [],
    );
    assert.ok(program);
    assert.deepEqual([...api.selectedExternals(program, "entry", "run")], []);
    assert.deepEqual([...api.selectedExternals(program, "entry", "discarded")], ["Holder"]);
});

test("a returned loan through a field reaches just the selected capture and its source", () => {
    const program = compile(`
class Point { x: int32; constructor(x: int32) { this.x = x; } }
class View { readonly p: borrow<Point, p>; constructor(p: Point) { this.p = p; } }
function read(watched: Point): int32 { return watched.x; }
function pick(a: Point): borrow<Point> { return a; }
function use(p: Point): int32 { const view = new View(p); return read(pick(view.p)); }
function call(f: () => int32): int32 { return f(); }
export function one(): int32 { const left = new Point(1); return call(() => use(left)); }
export function two(): int32 { const right = new Point(2); return call(() => use(right)); }
`);
    assert.deepEqual([...api.selectedOrigins(program, "one")], ["left", "left"]);
    assert.deepEqual([...api.selectedOrigins(program, "two")], ["right", "right"]);
});

test("a device result and a closed argument select layouts without selecting host code", () => {
    const facts = { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] };
    const named = [
        {
            name: "each",
            facts: {
                ...facts,
                thread: "program",
                inputs: [{ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }],
            },
        },
        { name: "Cells", facts: { category: "handle", device: true } },
        { name: "Tag", facts: { category: "value", device: true } },
        { name: "cells", facts: { ...facts, device: true } },
        { name: "bind", facts: { ...facts, types: [{ takes: "any" }], device: true } },
    ].map(row => ({ ...row, id: "test#" + row.name }));
    const modules = [
        {
            instance: "app",
            module: "entry",
            logical: "entry.ts",
            text: `
            import { each, cells, bind, Tag } from "./edge";
            type Record = { item: Tag };
            function work(): void { const xs = cells(); bind<Record>(); }
            export function run(): void { each(i => { work(); }); }
            export function idle(): void {}`,
        },
        {
            instance: "app",
            module: "edge",
            logical: "edge.ts",
            text: inlineDeclarations(
                `
            export declare function each(f: (i: uint32) => void): void;
            import { Copy } from "lang:capabilities";
            export declare class Cells implements Copy {}
            export declare class Tag implements Copy {}
            export declare function cells(): Cells;
            export declare function bind<T>(): void;`,
                named,
            ),
        },
    ];
    const project = projectOf({ library: true, roots: [["app", "entry"]], modules });
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    const program = assembly?.program ?? null;
    assert.deepEqual(
        [...diagnostics].map(d => [d.code, d.reason]),
        [],
    );
    assert.ok(program);
    assert.deepEqual([...api.selectedExternals(program, "entry", "run")], ["Cells", "Tag"]);
    assert.deepEqual([...api.selectedExternals(program, "entry", "idle")], []);
    assert.deepEqual(selected(program, "run"), ["run"]);
    assert.deepEqual([...api.deviceUses(program, "run")], ["External", "each", "Device", "cells", "Device", "bind"]);
});

test("device demand uses consistent paths from every selected launch", () => {
    const facts = { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] };
    const named = [
        {
            name: "each",
            facts: {
                ...facts,
                thread: "program",
                inputs: [{ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }],
            },
        },
        { name: "supports", facts: { ...facts, device: true, deviceRole: "has", inputs: [{}] } },
        { name: "host", facts },
        { name: "wide", facts: { ...facts, device: true } },
        { name: "small", facts: { ...facts, device: true } },
    ].map(row => ({ ...row, id: "test#" + row.name }));
    const source = `
import { each, supports, host, wide, small } from "./edge";
function both(): void { if (supports("wide")) wide(); else small(); }
function other(): void { small(); }
export function first(): void {
    each(i => { if (supports("wide")) { both(); if (!supports("wide")) { host(); other(); } } });
}
export function second(): void { each(i => { if (!supports("wide")) both(); }); }
export function run(): void { first(); second(); }
`;
    const edge = `
export declare function each(f: (i: uint32) => void): void;
export declare function supports(name: string): boolean;
export declare function host(): void;
export declare function wide(): void;
export declare function small(): void;
`;
    const modules = [
        { instance: "app", module: "entry", logical: "entry.ts", text: source },
        { instance: "app", module: "edge", logical: "edge.ts", text: inlineDeclarations(edge, named) },
    ];
    const project = projectOf({ library: true, roots: [["app", "entry"]], modules });
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    const program = assembly?.program ?? null;
    assert.deepEqual(
        [...diagnostics].map(d => d.code),
        [],
    );
    assert.ok(program);
    const common = ["External", "each", "Capability", "supports"];
    assert.deepEqual([...api.deviceUses(program, "first")], [...common, "Device", "wide"]);
    assert.deepEqual([...api.deviceUses(program, "second")], [...common, "Device", "small"]);
    assert.deepEqual([...api.deviceUses(program, "run")], [...common, "Device", "wide", "Device", "small"]);
    assert.deepEqual(
        ["first", "second", "run"].map(entry => api.selectedDevices(program, entry)),
        [2, 2, 3],
    );
});

test("a wait omits a dead storage owner but preserves its logical end at the common exit", () => {
    function trace(tail, hook = "") {
        const program = compile(`
import { drop } from "lang:classes";
class Box { n: int32; constructor() { this.n = 1; } ${hook} }
async function pause(): Task<void> {}
export async function run(wait: boolean): Task<int32> {
    const owner = new Box();
    const before = owner.n;
    if (wait) await pause();
    return ${tail};
}`);
        return [...api.pauseOwner(program)];
    }
    assert.deepEqual(trace("before"), ["storage", "retained"]);
    assert.deepEqual(trace("owner.n"), ["live", "storage", "retained"]);
    assert.deepEqual(trace("before", "@drop close(this: mut<Box>): void {}"), [
        "live",
        "cleanup",
        "required",
        "retained",
    ]);
});

// P4 and P8 are checked on each closed body before it enters the program.
// Redirect exactly one borrow after construction. Keep slot modes, types and operations intact.
test("closed bodies with redirected inputs lose access", async () => {
    const client = await compileChecker(),
        types = client.createTypes();
    const int = 0;
    client.addType(types, "nothing", false, "");
    const summaries = client.createSummaries(1, types);
    client.declare(summaries, true, false);
    const effects = client.solveAll(summaries);
    const input = type => ({ kind: "input", type });
    const loan = (type, content) => ({ kind: "loan", type, content });
    const lend = (from, to, access) => ({ kind: "lend", from, to, access });

    function verify(slots, operations, second, expected) {
        for (const damage of [false, true]) {
            const body = closeBody(client, types, { slots, operations });
            const places = body.rows.places.rows;
            assert.notDeepEqual(places[second].root, places[0].root);
            if (damage) {
                places[second].root = places[0].root;
            }
            const answer = client.check(body, effects, client.answersFor(" ".repeat(20000), types, ""), 0xffff_ffff);
            assert.equal(client.stopped(answer), false);
            assert.equal(client.accepted(answer), !damage);
            const found = range(client.findings(answer)).map(i => [
                client.codeAt(answer, i),
                client.foundAt(answer, i),
                client.declaredAt(answer, i),
            ]);
            assert.deepEqual(found, damage ? [expected] : []);
        }
    }

    // pair(a, b) becomes pair(a, a). The second borrow conflicts with the first.
    verify(
        [input(int), input(int), loan(int, "mut"), loan(int, "mut")],
        [lend(0, 2, "mut"), lend(1, 3, "mut"), { kind: "call", instance: 0, inputs: [2, 3] }],
        1,
        ["ACCESS03", 1, 0],
    );
});

const logger = 'import { drop } from "lang:classes"; class Log { @drop end(this: mut<Log>): void {} }';

test("a growing prefix of owners has just one published release per owner", () => {
    for (const n of [3, 6, 12, 24, 48]) {
        const lines = range(n).map(i => `const x${i} = new Log(); if (n === ${i}) return ${i};`);
        const program = compile(`${logger}
            export function run(n: int32): int32 { ${lines.join("\n")} return -1; }`);
        assert.equal(retained(program, true), n);
    }
});

function checkedEnds(source) {
    const program = compile(source);
    for (const body of range(api.bodyCount(program))) {
        assert.equal(api.wrongIn(program, body, true), null);
    }
    return [...api.ownerEnds(program)];
}

function sharedAt(rows, left, right) {
    const a = rows.find(row => row.destination === left),
        b = rows.find(row => row.destination === right);
    assert.ok(a && b, JSON.stringify(rows));
    assert.notEqual(a.start, b.start);
    assert.equal(a.action, b.action);
}

test("the same tail can return to the caller or carry an error", () => {
    sharedAt(
        checkedEnds(`${logger} export function run(ok: boolean): void {
        const owner = new Log(); if (ok) return; throw new Error("stop");
    }`),
        "return",
        "error",
    );
});

test("a loop step and a break share the per-round end", () => {
    sharedAt(
        checkedEnds(`${logger} export function run(stop: boolean): void {
        for (let i: int32 = 0; i < 3; i += 1) {
            const owner = new Log(); if (stop) break; else continue;
        }
    }`),
        "step",
        "break",
    );
});

test("the end of one task with different failure cuts keeps two actions", () => {
    const ends = checkedEnds(`export function run(owner: owned<Task<void>>, ok: boolean): void {
        if (ok) return; throw new Error("stop");
    }`);
    const normal = ends.find(row => row.destination === "return"),
        error = ends.find(row => row.destination === "error");
    assert.ok(normal && error, JSON.stringify(ends));
    assert.notEqual(normal.failure, null);
    assert.notEqual(error.failure, null);
    assert.notEqual(normal.failure, error.failure);
    assert.notEqual(normal.action, error.action);
});

test("closing while awaiting runs the owner end and keeps the close destination", () => {
    const ends = checkedEnds(`${logger}
        async function wait(): Task<void> {}
        export async function run(): Task<void> { const owner = new Log(); await wait(); }
    `);
    assert.ok(
        ends.some(row => row.destination === "close"),
        JSON.stringify(ends),
    );
    assert.ok(
        ends.some(row => row.destination === "return"),
        JSON.stringify(ends),
    );
});

// An ordinary helper implements a device method. A native primitive inside it remains a provider.
function implementedDevice({
    method = "chosen",
    place = true,
    signature = "self: Lane, value: T, site: uint32",
    body = "observe(site); return value;",
    device = true,
    role = null,
    callback = false,
    call = "const a = x.pick<uint32>(1); const b = x.pick<uint32>(a);",
    use = true,
} = {}) {
    const pure = { fails: false, reenters: false, thread: "any", requires: "nothing" };
    const named = [
        {
            name: "each",
            facts: {
                ...pure,
                thread: "program",
                inputs: [{ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }],
            },
        },
        { name: "Lane", facts: { category: "value", device: true } },
        {
            name: "Lane.pick",
            facts: {
                ...pure,
                device,
                deviceBody: { reference: method },
                devicePlace: place,
                ...(role === null ? {} : { deviceRole: role }),
                types: [{ takes: "any" }],
                receiver: {},
                inputs: [
                    { escapes: "no" },
                    ...(callback ? [{ escapes: "no", accepts: "native", calls: ["during", "repeated"] }] : []),
                ],
            },
        },
        { name: "observe", facts: { ...pure, device: true, inputs: [{}] } },
    ].map(row => ({ ...row, id: "test#" + row.name }));
    const modules = [
        {
            instance: "app",
            module: "entry",
            logical: "entry.ts",
            text: `
            import { each } from "./edge";
            export function run(): void { ${use ? "each(x => { " + call + " });" : ""} }`,
        },
        {
            instance: "app",
            module: "edge",
            logical: "edge.ts",
            text: inlineDeclarations(
                `
            import { choose as chosen } from "./helper"; import { Copy } from "lang:capabilities";
            export declare function each(f: (x: Lane) => void): void;
            export declare class Lane implements Copy {
                readonly index: uint32;
                pick<T extends uint32 | int32>(value: T${callback ? ", combine: (a: T, b: T) => T" : ""}): T;
            }
            export declare function observe(site: uint32): void;`,
                named,
            ),
        },
        {
            instance: "app",
            module: "helper",
            logical: "helper.ts",
            text: `
            import { Lane, observe } from "./edge";
            export function choose<T extends uint32 | int32>(${signature}): T { ${body} }`,
        },
    ];
    const project = projectOf({ library: true, roots: [["app", "entry"]], modules });
    return api.checkSource(build(api, project));
}

test("device bodies bind the selected generic function and preserve the original sites", () => {
    const result = implementedDevice();
    assert.ok(result.assembly?.program, JSON.stringify([result.issue, result.diagnostics, result.limit]));
    const p = result.assembly?.program;
    assert.equal(api.selectedDevices(p, "run"), 3);
    const uses = [...api.deviceUses(p, "run")];
    assert.ok(uses.includes("Placement"), JSON.stringify(uses));
    assert.ok(
        uses.some((item, i) => item === "Device" && uses[i + 1] === "observe"),
        JSON.stringify(uses),
    );
    assert.ok(!uses.some((item, i) => item === "Device" && uses[i + 1] === "pick"), JSON.stringify(uses));
    const noSite = implementedDevice({ place: false, signature: "self: Lane, value: T", body: "return value;" });
    assert.ok(noSite.assembly?.program, JSON.stringify([noSite.issue, noSite.diagnostics]));
});

test("a device body invokes the same static function supplied to the method", () => {
    const result = implementedDevice({
        callback: true,
        place: false,
        signature: "self: Lane, value: T, combine: (a: T, b: T) => T",
        body: "return combine(value, value);",
        call: "const n = x.pick<uint32>(1, (a, b) => a + b);",
    });
    assert.ok(result.assembly?.program, JSON.stringify([result.issue, result.diagnostics, result.limit]));
    assert.equal(api.selectedDevices(result.assembly?.program, "run"), 3);
});

test("a device body needs a matching definition even on an unused method", () => {
    for (const other of [
        { method: "absent" },
        { method: "observe" },
        { device: false },
        { role: "shared" },
        { signature: "self: Lane, value: T" },
        { signature: "self: Lane, value: T, site: int32", body: "return value;" },
        { signature: "self: uint32, value: T, site: uint32" },
        { signature: "self: Lane, value: owned<T>, site: uint32" },
    ]) {
        const result = implementedDevice({ ...other, use: false });
        assert.equal(result.assembly, null, JSON.stringify(other));
        assert.ok(
            result.diagnostics.some(d => d.code === "EXTERNAL02"),
            JSON.stringify([other, result.issue, result.diagnostics]),
        );
    }
});

test("a method body preserves the barrier at the caller and checks the implementation", () => {
    const divergent = implementedDevice({
        role: "barrier",
        call: "if (x.index !== 0) { const n = x.pick<uint32>(1); }",
    });
    assert.ok(
        divergent.diagnostics.some(d => d.code === "KERNEL04" && d.site.path === "entry.ts"),
        JSON.stringify(divergent.diagnostics),
    );
    const bad = implementedDevice({ body: "let data: uint32[] = []; data.push(1); return value;" });
    assert.ok(
        bad.diagnostics.some(d => d.code === "KERNEL02" && d.site.path === "helper.ts"),
        JSON.stringify(bad.diagnostics),
    );
});
