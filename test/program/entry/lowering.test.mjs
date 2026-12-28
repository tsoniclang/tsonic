import assert from "node:assert/strict";
import { before, test } from "node:test";
import { nameAll } from "../../../bootstrap/statements.mjs";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/native.tsonic.ts", { roots: ["src/index.ts"] });
});

function compile(text, external = null) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    if (external !== null) {
        if (external.provider) {
            api.addModule(project, "runtime", "source.ts", Buffer.from(external.provider));
            api.addProvider(project, "runtime", "source.ts");
        }
        api.addModule(project, "app", "native.ts", Buffer.from(external.text));
        nameAll(api, project, { instance: "app", module: "native.ts" }, external.text, external.named);
    }
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual([...result.diagnostics].map(row => [row.code, row.site.line, row.site.column, row.reason]), []);
    assert.ok(result.program, JSON.stringify([result.issue, result.limit]));
    return result.program;
}

function body(program, name) {
    for (let i = 0; i < api.bodyCount(program); i += 1) if (api.bodyText(program, i) === name) return i;
    assert.fail("Missing body " + name);
}

function storageOf(program) {
    const selected = api.selectedEntries(program, null);
    assert.ok(selected);
    const uses = api.listGroups(program, selected);
    return (name, local) => {
        const group = api.listGroup(program, selected, uses, body(program, name), local);
        const answer = api.groupNeeds(uses, group);
        const marks = ["lengthChange", "capacity", "removal", "readProjection", "changeProjection"];
        return { group, needs: answer === null ? null : marks.filter(key => answer[key]) };
    };
}

function needs(program, name, local) {
    return storageOf(program)(name, local).needs;
}

test("read views share a parameter without joining independent lists", () => {
    const program = compile(`
        function sum(xs: int32[]): int32 { let n: int32 = 0; for (const x of xs) n += x; return n; }
        function grow(xs: mut<int32[]>): void { xs.insert(4); }
        export function run(): int32 {
            const xs: int32[] = [1, 2, 3];
            let ys: int32[] = [1, 2];
            grow(ys);
            return sum(xs) + sum(ys);
        }`);
    assert.deepEqual(needs(program, "run", "xs"), ["readProjection"]);
    assert.deepEqual(needs(program, "run", "ys"), ["lengthChange", "readProjection"]);
    assert.deepEqual(needs(program, "grow", "xs"), ["lengthChange", "readProjection"]);
});

test("element stores preserve length and whole transfers carry later needs back", () => {
    const program = compile(`
        export function run(): int32 {
            let xs: int32[] = [1, 2];
            xs[0] = 4;
            let ys: int32[] = [1, 2];
            let zs = move(ys);
            zs.reserve(4);
            zs.remove(1);
            return xs[0] + zs[0];
        }`);
    assert.deepEqual(needs(program, "run", "xs"), []);
    for (const name of ["ys", "zs"]) assert.deepEqual(needs(program, "run", name), ["lengthChange", "capacity", "removal"]);
});

test("public inputs and escaping results require the general representation", () => {
    const program = compile(`
        export function input(xs: int32[]): int32 { return xs[0]; }
        export function output(): int32[] { let xs: int32[] = [1, 2]; return move(xs); }`);
    assert.equal(needs(program, "input", "xs"), null);
    assert.equal(needs(program, "output", "xs"), null);
});

test("an immediate change through an element requires a projection but no growth", () => {
    const program = compile(`
        function bump(x: mut<int32>): void { x += 1; }
        export function run(): int32 {
            let xs: int32[] = [1, 2];
            bump(xs[0]);
            return xs[0];
        }`);
    assert.deepEqual(needs(program, "run", "xs"), ["changeProjection"]);
});

test("a whole range passed as a slice needs a view and a saved loan stays unknown", () => {
    const program = compile(`
        function size(xs: Slice<int32>): uint32 { return xs.len(); }
        export function run(): uint32 {
            const xs: int32[] = [1, 2];
            const ys: int32[] = [3, 4];
            const saved: borrow<int32[]> = ys;
            return size(xs) + saved.len();
        }`);
    assert.deepEqual(needs(program, "run", "xs"), ["readProjection"]);
    assert.equal(needs(program, "run", "ys"), null);
});

test("a read-only forwarding cycle propagates an escaping projection", () => {
    const program = compile(`
        function first(xs: int32[], stop: boolean): borrow<int32, xs> {
            if (stop) return xs[0];
            return first(xs, true);
        }
        export function run(): int32 {
            const xs: int32[] = [1, 2];
            return first(xs, false);
        }`);
    assert.equal(needs(program, "run", "xs"), null);
});

test("source provisions add checked recursive code without publishing another entry", () => {
    const program = compile(`
        import { leaf } from "./native.js";
        export function run(): int32 { return 42; }
        export function other(x: int32): int32 { return leaf(x); }
    `, {
        provider: "export function helper(x: int32): int32 { if (x === 1) return helper(0); return x; }",
        text: "export declare function leaf(x: int32): int32;",
        named: [{ id: "native#leaf", name: "leaf", facts: {
            fails: false, thread: "any", requires: "nothing", inputs: [{}],
        } }],
    });
    const run = body(program, "run"), helper = body(program, "helper");
    assert.equal(api.sourceProvider(program, run, helper, false), "Selected");
    assert.equal(api.sourceProvider(program, run, helper, true), "Cycle");
    assert.equal(api.sourceProvider(program, run, run, false), "Missing");
});

test("a private source factory supplies the checked layout without publishing another entry", () => {
    const project = api.createProject(true);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "main.ts", Buffer.from(`
        function make(): int32 { return 42; }
        export function main(): void { make(); }
    `));
    api.addModule(project, "private", "factory.ts", Buffer.from(`
        import { RecordValue } from "./record.js";
        export function make(text: string): RecordValue { return new RecordValue(text); }
        export function unused(): int32 { return 0; }
    `));
    api.addModule(project, "private", "record.ts", Buffer.from(`
        export class RecordValue {
            readonly text: string;
            constructor(text: string) { this.text = text; }
        }
    `));
    api.addProvider(project, "private", "factory.ts");
    api.addRoot(project, "app", "main.ts");
    const result = api.checkSource(project);
    assert.ok(result.program, JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
    assert.deepEqual(api.programEntries(result.program), []);
    assert.equal(api.privateProvider(result.program, false), "Selected");
    assert.equal(api.privateProvider(result.program, true), "Cycle");
});

test("ordered choices keep one observation, distinct values and the original default", () => {
    const program = compile(`
        function side(x: int32): int32 { return x; }
        export function run(x: int32): int32 {
            if (x === 5) return 1; else if (4 === x) return 2; else if (x === 2) return 3; else return 4;
        }
        export function stop(x: int32): int32 {
            if (x === 1) return 5; else if (x === 2) return 6; else if (side(x) === 3) return 7; else return 8;
        }
        export function two(x: int32, y: int32): int32 {
            if (x === 1) return 1; else if (y === 2) return 2; else return 3;
        }
        export function duplicate(x: int32): int32 {
            if (x === 5) return 1; else if (x === 5) return 2; else return 3;
        }
        export function text(x: string): int32 {
            if (x === "a") return 1; else if (x === "b") return 2; else return 3;
        }
        export function tags(x: string | int32 | boolean): int32 {
            if (is<string>(x)) return 1; else if (is<int32>(x)) return 2; else return 3;
        }
    `);
    for (const delayed of [false, true]) {
        for (const [name, count] of Object.entries({ run: 3, stop: 2, two: 0, duplicate: 0, text: 2, tags: 2 })) {
            assert.equal(api.chainLength(program, body(program, name), delayed), count, name);
        }
    }
});

test("guards remain in the body or step under both read orders", () => {
    const program = compile(`
        export function before(a: int32, b: int32): int32 {
            let n = a;
            while (n < b) n += 1;
            return n;
        }
        export function after(a: int32, b: int32): int32 {
            let n = a;
            do { n += 1; if (n === 3) continue; } while (n < b);
            return n;
        }`);
    for (const delayed of [false, true]) {
        assert.equal(api.loopPhase(program, body(program, "before"), delayed), "body");
        assert.equal(api.loopPhase(program, body(program, "after"), delayed), "step");
    }
});

test("a traversal and an independent break are not ordinary tests", () => {
    const program = compile(`
        export function each(xs: int32[]): int32 {
            let n: int32 = 0;
            for (const x of xs) n += x;
            return n;
        }
        export function stop(a: int32): int32 {
            let n = a;
            for (;;) { n += 1; if (n > 3) break; }
            return n;
        }`);
    for (const name of ["each", "stop"]) assert.equal(api.loopPhase(program, body(program, name), false), null);
});

test("the guard cannot subsume a suspension", () => {
    const program = compile(`
        async function more(): Task<boolean> { return false; }
        export async function run(): Task<int32> {
            let n: int32 = 0;
            while (await more()) n += 1;
            return n;
        }`);
    assert.equal(api.loopPhase(program, body(program, "run"), false), null);
});

test("a failing test keeps its own failure edge inside the handler", () => {
    const program = compile(`
        export function run(a: int32): int32 {
            let n: int32 = 0;
            try { while (10 / a > n) n += 1; } catch (e) { return -1; }
            return n;
        }`);
    assert.equal(api.loopPhase(program, body(program, "run"), false), "body");
});

function immediate(program) {
    const tasks = api.readyTasks(program);
    return (name, index = 0) => {
        const answer = api.immediateTask(program, tasks, body(program, name), index);
        return answer === null ? null : [api.bodyText(program, answer.callee), answer.requiresInlineResume];
    };
}

test("expand each chain of immediate awaits independently, including repeated and recursive dependencies", () => {
    const calls = {
        leaf: [], twice: ["leaf", "leaf"], middle: ["twice"], outer: ["twice", "middle"],
        left: ["right"], right: ["left"], mixed: ["leaf", "right"], root: ["outer", "mixed"],
    };
    const program = compile(Object.entries(calls).map(([name, children]) =>
        `export async function ${name}(): Task<int32> {
            ${children.map(child => `await ${child}();`).join("\n")}
            return 1;
        }`).join("\n"));
    const at = immediate(program);
    function finishes(name, chain) {
        return !chain.includes(name) && calls[name].every(child => finishes(child, [...chain, name]));
    }
    for (const [name, children] of Object.entries(calls)) {
        children.forEach((child, index) => {
            const expected = finishes(child, []) ? [child, calls[child].length !== 0] : null;
            assert.deepEqual(at(name, index), expected, name + " awaiting " + child);
        });
    }
});

test("a task can finish with an execution error and be consumed under a handler", () => {
    const program = compile(`
        async function fail(): Task<int32> { throw new Error("early"); }
        async function caught(): Task<int32> {
            try { return await fail(); } catch (e) { return 7; }
        }
        export async function run(): Task<int32> { return await caught(); }`);
    const at = immediate(program);
    assert.deepEqual(at("caught"), ["fail", false]);
    assert.deepEqual(at("run"), ["caught", true]);
});

test("a saved task, a synchronous factory and an unknown task cannot prove completion", () => {
    const program = compile(`
        async function seed(): Task<int32> { return 1; }
        function effect(): int32 { return 2; }
        function factory(): Task<int32> { return seed(); }
        async function saved(): Task<int32> { const t = seed(); const n = effect(); return n + await move(t); }
        async function hold(t: owned<Task<int32>>): Task<int32> { return await move(t); }
        export async function app(): Task<int32> {
            const a = await saved();
            const b = await factory();
            return a + b + await hold(seed());
        }`);
    const at = immediate(program);
    assert.equal(at("saved"), null);
    assert.equal(at("hold"), null);
    for (let i = 0; i < 3; i += 1) assert.equal(at("app", i), null);
});

test("finalizers and handlers participate even when the main path has no wait", () => {
    const program = compile(`
        async function seed(): Task<int32> { return 1; }
        function unknown(): Task<int32> { return seed(); }
        async function done(): Task<int32> { try { return 3; } finally { await seed(); } }
        async function close(): Task<int32> { try { return 3; } finally { await unknown(); } }
        async function recover(n: owned<int32>): Task<int32> {
            try { return 4 / n; } catch (e) { return await unknown(); }
        }
        export async function app(): Task<int32> {
            const a = await done();
            const b = await close();
            return a + b + await recover(1);
        }`);
    const at = immediate(program);
    assert.deepEqual(at("done"), ["seed", false]);
    assert.deepEqual(at("app"), ["done", true]);
    assert.equal(at("app", 1), null);
    assert.equal(at("app", 2), null);
});

test("a waiting producer prevents proof and a background call supplies no await", () => {
    const program = compile(`
        async function* items(): AsyncSequence<int32> { yield 1; }
        async function sum(): Task<int32> {
            let n: int32 = 0;
            for await (const item of items()) n += item;
            return n;
        }
        async function leaf(): Task<int32> { return 1; }
        export async function app(): Task<int32> {
            leaf();
            const n = await sum();
            return n + await leaf();
        }`);
    const at = immediate(program);
    assert.equal(at("app"), null);
    assert.deepEqual(at("app", 1), ["leaf", false]);
});

test("walk each holder independently to compare groups and directed read demands", () => {
    const program = compile(`
        function size(xs: int32[]): uint32 { return xs.len(); }
        function grow(values: mut<int32[]>): void { values.resize(5, 0); }
        function relay(arg: mut<int32[]>): void { grow(arg); }
        export function run(p: boolean): uint32 {
            let a: int32[] = [1];
            let b: int32[] = [2];
            let c: int32[] = [3];
            let d: int32[] = [4];
            let dest = move(a);
            if (p) dest = move(b);
            relay(dest);
            c.reserve(8);
            return size(c) + size(dest) + d.len();
        }`);
    const at = storageOf(program);
    const holders = ["run.a", "run.b", "run.dest", "run.c", "run.d", "relay.arg", "grow.values", "size.xs"];
    const results = new Map(holders.map(key => [key, at(...key.split("."))]));
    const transfers = [["run.a", "run.dest"], ["run.b", "run.dest"], ["run.dest", "relay.arg"], ["relay.arg", "grow.values"]];
    const reads = [["run.c", "size.xs"], ["run.dest", "size.xs"]];
    const demands = new Map([["run.c", ["capacity"]], ["grow.values", ["lengthChange", "removal"]]]);
    for (const start of holders) {
        const same = new Set([start]);
        for (const here of same) {
            for (const [a, b] of transfers) {
                if (a === here) same.add(b);
                if (b === here) same.add(a);
            }
        }
        const actual = results.get(start);
        for (const [other, view] of results) assert.equal(view.group === actual.group, same.has(other), start + " and " + other);
        const marks = new Set();
        for (const here of same) {
            for (const mark of demands.get(here) ?? []) marks.add(mark);
            if (reads.some(([from]) => from === here)) marks.add("readProjection");
        }
        assert.deepEqual(new Set(actual.needs), marks, start);
        assert.notEqual(actual.needs, null, start);
    }
});

test("field, capture, indirect call and external change all require general list storage", () => {
    const program = compile(`
        import { update } from "./native.js";
        class Bag {
            items: int32[];
            constructor(items: owned<int32[]>) { this.items = move(items); }
        }
        export function run(callback: (arg: mut<int32[]>) => void): uint32 {
            let field: int32[] = [1];
            const bag = new Bag(move(field));
            const captured: int32[] = [2];
            const read = (): uint32 => captured.len();
            let indirect: int32[] = [3];
            callback(indirect);
            let outside: int32[] = [4];
            update(outside);
            return read() + bag.items.len();
        }`, {
        text: "export declare function update(xs: mut<int32[]>): void;",
        named: [{ id: "native#update", name: "update", facts: {
            fails: false, thread: "any", requires: "nothing", inputs: [{ keeps: false, escapes: "no" }],
        } }],
    });
    const at = storageOf(program);
    for (const name of ["field", "captured", "indirect", "outside"]) assert.equal(at("run", name).needs, null, name);
});

test("a header preserves the first check, a nonempty step and the destinations of labelled exits", () => {
    const program = compile(`
        function more(n: int32): boolean { return n < 4; }
        export function zero(): int32 {
            let n = 5;
            while (n < 4) n += 1;
            return n;
        }
        export function tested(a: int32): int32 {
            let n = a;
            while (more(n)) n += 1;
            return n;
        }
        export function steps(n: int32): int32 {
            let sum = 0;
            for (let i = 0; i < n; i += 1) { if (i === 2) continue; sum += i; }
            return sum;
        }
        export function labelled(n: int32): int32 {
            let i = 0;
            outer: while (i < n) {
                for (;;) { if (i === 3) break outer; i += 1; break; }
            }
            return i;
        }
        export function replaced(n: int32): int32 {
            let i = 0;
            do {
                i += 1;
                try { continue; } finally { if (i === 3) break; }
            } while (i < n);
            return i;
        }`);
    for (const delayed of [false, true]) {
        for (const name of ["zero", "steps", "labelled", "replaced"]) {
            assert.equal(api.headerCount(program, body(program, name), delayed), 1, name);
        }
        assert.equal(api.loopPhase(program, body(program, "replaced"), delayed), "step");
    }
    // The ordered placement permits the call in the test. A late read
    // may require a separate statement before it.
    assert.equal(api.loopPhase(program, body(program, "tested"), false), "body");
});

test("the false path cannot bypass the end of a temporary in the condition", () => {
    const program = compile(`
        class Check {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Check>): void { this.n += 1; }
        }
        function more(x: Check): boolean { return x.n > 0; }
        export function run(): void {
            let n: int32 = 3;
            while (more(new Check(n))) n -= 1;
        }`);
    for (const delayed of [false, true]) assert.equal(api.headerCount(program, body(program, "run"), delayed), 0);
});

test("a complete infallible end has a grant only at the actual whole action", () => {
    const program = compile(`
class Light { constructor() {} @drop close(this: mut<Light>): void {} }
export function run(stop: boolean): void {
    const simple = new Light();
    let parts: { a: Light, b: Light } = { a: new Light(), b: new Light() };
    const moved = move(parts.a);
    parts.a = new Light();
    parts.b = new Light();
    if (stop) return;
    throw new Error("leave");
}`);
    const ends = name => api.endsOf(program, body(program, "run"), name);
    assert.match(ends("simple"), /^\++$/);
    // Replacement ends only b. After repairing a, the exit can end the complete record.
    assert.match(ends("parts"), /-/);
    assert.match(ends("parts"), /\+/);
    assert.match(ends("moved"), /^\++$/);
});

test("each position holder keeps one live text through a walk or keeps its ordinary representation", () => {
    const program = compile(`
export function count(s: string): uint32 {
    let p: Position | null = s.start;
    let n: uint32 = 0;
    while (p !== null) { n += 1; p = p.next(); }
    return n;
}
export function reverse(a: string, b: string): boolean {
    let p: Position | null = b.end;
    const q = a.start;
    while (p !== null) { if (p.code !== null) return true; p = p.previous(); }
    return q.code === null;
}
export function changed(a: string, b: string): boolean {
    let s = a;
    const p = s.start;
    s = b;
    return p.code === null;
}
export function join(a: string, b: string, select: boolean): boolean {
    let p = a.start;
    if (select) p = b.start;
    return p.code === null;
}
function use(x: Position): boolean { return x.code === null; }
export function called(a: string): boolean { const p = a.start; return use(p); }
export function returned(a: string): Position { const p = a.start; return p; }
export function captured(a: string): () => boolean { const p = a.start; return move((): boolean => p.code === null); }
`);
    const from = (name, slot = "p") => api.walkSource(program, body(program, name), slot);
    assert.equal(from("count"), "s");
    assert.equal(from("reverse"), "b");
    assert.equal(from("reverse", "q"), "a");
    for (const name of ["changed", "join", "called", "returned", "captured"]) assert.equal(from(name), null, name);
});

test("one observation permits presence without granting a new evaluation order", () => {
    const program = compile(`
export function first(s: string, t: string): boolean { return s.find(t) !== null; }
export function last(s: string): boolean { const p = s.findLast(""); return p === null; }
export function used(s: string): boolean { const p = s.find("a"); return p !== null && p === s.start; }
export function checked(s: string, t: string): boolean { return s.find("x", t.end) === null; }
export function twice(s: string): boolean { const p = s.findLast("b"); return p === null || p === s.end; }
export function has(m: Map<string, int32>, k: string): boolean { return m.has(k); }
export function member(s: Set<int32>): boolean { return s.has(7); }
export function lookup(m: Map<string, int32>, k: string): int32 { return m[k]; }
export function ignored(s: string): void { s.find("x"); }
`);
    for (const delayed of [false, true]) {
        for (const [name, expected] of Object.entries({ first: "T", last: "T", used: "", checked: "", twice: "",
            has: "M", member: "M", lookup: "", ignored: "" })) {
            assert.equal(api.searches(program, body(program, name), delayed), expected, name);
        }
    }
});

test("a live returned loan identifies its call and the actual selected index in the producer", () => {
    const program = compile(`
async function pause(): Task<void> {}
function element(rows: int32[], i: uint32): borrow<int32, rows> { return rows[i]; }
export async function through(rows: owned<int32[]>, i: uint32): Task<int32> {
    const item: borrow<int32> = element(rows, i);
    await pause();
    return item;
}
export async function direct(rows: owned<int32[]>, i: uint32): Task<int32> {
    const item: borrow<int32> = rows[i];
    await pause();
    return item;
}`);
    assert.equal(api.returnedPath(program, body(program, "through"), true), true);
    assert.equal(api.returnedPath(program, body(program, "element"), false), true);
    assert.equal(api.returnedPath(program, body(program, "direct"), true), false);
});
