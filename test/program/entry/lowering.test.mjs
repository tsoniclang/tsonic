import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/native.tsonic.ts", { roots: ["src/index.ts"] });
});

function compile(text) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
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

function needs(program, name, local) {
    const answer = api.listNeeds(program, body(program, name), local);
    if (answer === null) return null;
    return ["lengthChange", "capacity", "removal", "readProjection", "changeProjection"].filter(key => answer[key]);
}

test("read views share a parameter without joining independent lists", () => {
    const program = compile(`
        function sum(xs: int32[]): int32 { let n: int32 = 0; for (const x of xs) n += x; return n; }
        function grow(xs: mut<int32[]>): void { xs.add(4); }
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
        function size(xs: Slice<int32>): uint32 { return xs.count; }
        export function run(): uint32 {
            const xs: int32[] = [1, 2];
            const ys: int32[] = [3, 4];
            const saved: borrow<int32[]> = ys;
            return size(xs) + saved.count;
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
