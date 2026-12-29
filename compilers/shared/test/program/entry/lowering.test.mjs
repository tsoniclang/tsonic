import { addExecutor, addFrame, frameSource, reportSource } from "./executor.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { compileClient, inlineDeclarations } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/native.tsonic.ts", { roots: ["src/index.ts"] });
});

function compile(text, external = null, driver = null) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    if (external !== null) {
        api.addModule(project, "app", "native.ts", Buffer.from(inlineDeclarations(external.text, external.named)));
    }
    api.addRoot(project, "app", "entry.ts");
    driver?.(api, project);
    const result = api.checkSource(project);
    assert.deepEqual(
        [...result.diagnostics].map(row => [row.code, row.site.line, row.site.column, row.reason]),
        [],
    );
    assert.ok(result.assembly?.program, JSON.stringify([result.issue, result.limit]));
    return result.assembly?.program;
}

function body(program, name) {
    for (let i = 0; i < api.bodyCount(program); i += 1) {
        if (api.bodyText(program, i) === name) {
            return i;
        }
    }
    assert.fail("Missing body " + name);
}

function storageOf(program) {
    const selected = api.selectedEntries(program, null);
    assert.ok(selected);
    const uses = api.listGroups(program, selected);
    const representatives = [];
    return (name, local) => {
        const number = body(program, name);
        const node = api.listNode(program, selected, number, local);
        let group = representatives.findIndex(previous => api.sameListGroup(uses, previous, node));
        if (group < 0) {
            group = representatives.length;
            representatives.push(node);
        }
        const answer = api.groupNeeds(uses, number, node);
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
        function grow(xs: mut<int32[]>): void { xs.push(4); }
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

test("owners enter task and sequence frames in the same storage group as their callers", () => {
    const program = compile(
        `
        async function waitFor(xs: owned<int32[]>): Task<uint32> {
            let held = move(xs);
            held.reserve(4);
            return held.len();
        }
        function* steps(xs: owned<int32[]>): Sequence<uint32> {
            let held = move(xs);
            yield held.len();
            held.push(7);
            yield held.len();
        }
        export async function run(): Task<uint32> {
            let first: int32[] = [1];
            let second: int32[] = [2];
            let size = await waitFor(move(first));
            for (const n of steps(move(second))) size += n;
            return size;
        }`,
        null,
        (client, project) => {
            addExecutor(client, project);
            addFrame(client, project);
        },
    );
    const at = storageOf(program);
    for (const [caller, producer, need] of [
        ["first", "waitFor", "capacity"],
        ["second", "steps", "lengthChange"],
    ]) {
        const actual = at("run", caller);
        assert.deepEqual(actual.needs, [need]);
        assert.deepEqual(at(producer, "xs"), actual);
        assert.deepEqual(at(producer, "held"), actual);
    }
});

test("a function value fixes the calling convention for its direct callers too", () => {
    const program = compile(`
        function size(xs: owned<int32[]>): uint32 { return xs.len(); }
        function apply(f: (ys: owned<int32[]>) => uint32): uint32 { return f([1]); }
        export function run(): uint32 {
            let direct: int32[] = [1, 2];
            return size(move(direct)) + apply(size);
        }`);
    const at = storageOf(program);
    assert.equal(at("size", "xs").needs, null);
    assert.deepEqual(at("run", "direct"), at("size", "xs"));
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
    for (const name of ["ys", "zs"]) {
        assert.deepEqual(needs(program, "run", name), ["lengthChange", "capacity", "removal"]);
    }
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

function registeredDriver(main, options = {}) {
    const project = api.createProject(true);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "main.ts", Buffer.from(main));
    api.addRoot(project, "app", "main.ts");
    if (!options.absent) {
        api.addModule(project, "private", "entry.ts", Buffer.from('export { run as startLoop } from "./loop.js";'));
        api.addModule(
            project,
            "private",
            "loop.ts",
            Buffer.from(`
            import { once } from "lang:ownership";
            export function run(job: owned<once<() => void>>): void { job(); }
            export function run(job: owned<once<() => Task<void>>>): void {}
        `),
        );
        api.addDriver(project, "launch", "private", "entry.ts", options.name ?? "startLoop");
        if (options.repeat) {
            api.addDriver(project, "launch", "private", "entry.ts", "startLoop");
        }
    }
    if (!options.noFrame) {
        addFrame(api, project);
    }
    return api.checkSource(project);
}

test("the private launch pair resolves through an alias and stays out of synchronous entry demand", () => {
    const source = "function recurse(): void { recurse(); } export function main(): void { recurse(); }";
    const result = registeredDriver(source);
    assert.ok(result.assembly?.program, JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
    assert.deepEqual(api.programEntries(result.assembly?.program), []);
    assert.equal(api.driverState(result.assembly?.program), "unused");
    assert.equal(api.driverState(registeredDriver(source, { absent: true }).assembly?.program), "absent");
    for (const options of [{ repeat: true }, { name: "missing" }, { name: "a,b" }]) {
        assert.equal(registeredDriver(source, options).assembly, null);
    }
});

test("task entry requires the synchronous launcher and ordinary recursion does not form a driver cycle", () => {
    const source = "export async function main(): Task<void> {}";
    const result = registeredDriver(source);
    assert.ok(result.assembly?.program, JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
    assert.equal(api.driverState(result.assembly?.program), "selected");
    assert.equal(
        api.driverState(registeredDriver(source, { noFrame: true }).assembly?.program),
        "Missing driver frame",
    );
    assert.equal(api.driverState(registeredDriver(source, { absent: true }).assembly?.program), "Missing driver start");
});

test("the case launcher enters both kinds of main without requiring an incoming executor", () => {
    for (const main of [
        "export async function main(): Task<void> {}",
        "async function work(): Task<void> {} export function main(): void { work(); }",
    ]) {
        const project = api.createProject(true);
        api.limitSource(project, 16, 1000000, 100000, 100);
        api.limitAnalysis(project, 128, 100000000, 1000);
        api.limitEvaluation(project, 10000, 128, 100000);
        api.addModule(project, "app", "main.ts", Buffer.from(main));
        api.addRoot(project, "app", "main.ts");
        addExecutor(api, project);
        addFrame(api, project);
        const checked = api.checkSource(project);
        assert.ok(checked.assembly?.program, JSON.stringify([checked.issue, checked.limit, checked.diagnostics]));
        assert.equal(api.driverState(checked.assembly?.program), "selected");
    }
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
    for (const name of ["each", "stop"]) {
        assert.equal(api.loopPhase(program, body(program, name), false), null);
    }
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
        leaf: [],
        twice: ["leaf", "leaf"],
        middle: ["twice"],
        outer: ["twice", "middle"],
        left: ["right"],
        right: ["left"],
        mixed: ["leaf", "right"],
        root: ["outer", "mixed"],
    };
    const program = compile(
        Object.entries(calls)
            .map(
                ([name, children]) =>
                    `export async function ${name}(): Task<int32> {
            ${children.map(child => `await ${child}();`).join("\n")}
            return 1;
        }`,
            )
            .join("\n"),
    );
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
    for (let i = 0; i < 3; i += 1) {
        assert.equal(at("app", i), null);
    }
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
    const transfers = [
        ["run.a", "run.dest"],
        ["run.b", "run.dest"],
        ["run.dest", "relay.arg"],
        ["relay.arg", "grow.values"],
    ];
    const reads = [
        ["run.c", "size.xs"],
        ["run.dest", "size.xs"],
    ];
    const demands = new Map([
        ["run.c", ["capacity"]],
        ["grow.values", ["lengthChange", "removal"]],
    ]);
    for (const start of holders) {
        const same = new Set([start]);
        for (const here of same) {
            for (const [a, b] of transfers) {
                if (a === here) {
                    same.add(b);
                }
                if (b === here) {
                    same.add(a);
                }
            }
        }
        const actual = results.get(start);
        for (const [other, view] of results) {
            assert.equal(view.group === actual.group, same.has(other), start + " and " + other);
        }
        const marks = new Set();
        for (const here of same) {
            for (const mark of demands.get(here) ?? []) {
                marks.add(mark);
            }
            if (reads.some(([from]) => from === here)) {
                marks.add("readProjection");
            }
        }
        assert.deepEqual(new Set(actual.needs), marks, start);
        assert.notEqual(actual.needs, null, start);
    }
});

test("field, capture, indirect call and external change all require general list storage", () => {
    const program = compile(
        `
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
        }`,
        {
            text: "export declare function update(xs: mut<int32[]>): void;",
            named: [
                {
                    id: "native#update",
                    name: "update",
                    facts: {
                        fails: false,
                        thread: "any",
                        requires: "nothing",
                        inputs: [{ keeps: false, escapes: "no" }],
                    },
                },
            ],
        },
    );
    const at = storageOf(program);
    for (const name of ["field", "captured", "indirect", "outside"]) {
        assert.equal(at("run", name).needs, null, name);
    }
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
    for (const delayed of [false, true]) {
        assert.equal(api.headerCount(program, body(program, "run"), delayed), 0);
    }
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

const waitTypes = `
    type Delivery = (error: owned<Error | null>) => void;
    type Accept = (resume: owned<Delivery>) => void;
    type Action = () => void;
    type Live = () => boolean;`;
const installWait = `export function attach(register:owned<Accept>, detach:owned<Action>,
    question:owned<Live | null>, deliver:owned<Delivery>):origins<Action, never> {
    return ():void => {};
}`;

function withInstallation(options = {}) {
    const project = api.createProject(false);
    api.limitSource(project, 20, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    const third = options.live ? ", live: owned<Live>" : "";
    const annotation = options.live ? ',live:native({keeps:true,calls:["later","repeated"],accepts:"native"})' : "";
    const argument = options.live ? ", ():boolean => true" : "";
    const call = options.indirect ? "const park = pause; return park" : "return pause";
    const normal = options.normal
        ? `
        import { bind } from "dependency:tasks";
        export function ordinary(register:owned<Accept>, detach:owned<Action>, deliver:owned<Delivery>):void {
            const stop = bind(move(register), move(detach), null, move(deliver));
            stop();
        }
    `
        : "";
    api.addModule(
        project,
        "app",
        "wait.ts",
        Buffer.from(`
        import { attr, native } from "lang:attributes";
        ${waitTypes}
        attr(native({runtime: "task.suspend", thread: "any", executor: "caller", requires:"nothing",
            reenters:true, fails:true, failslater:true, failsclose:true}),
            { register:native({keeps:false,calls:["during"],accepts:"native"}),
              detach:native({keeps:true,calls:["later"],accepts:"native"})${annotation} });
        declare function pause(register:owned<Accept>, detach:owned<Action>${third}):Task<void>;
        ${normal}
        export function unused():void {}
        export function wait(register:owned<Accept>, detach:owned<Action>):Task<void> {
            ${call}(move(register), move(detach)${argument});
        }
    `),
    );
    api.addRoot(project, "app", "wait.ts");
    addExecutor(api, project);
    addFrame(api, project);
    if (!options.missing) {
        api.addModule(project, "owner", "task.ts", Buffer.from(waitTypes + (options.install ?? installWait)));
        api.addModule(project, "owner", "index.ts", Buffer.from('export {attach as bind} from "./task.js";'));
        api.addDriver(project, "install", "owner", "index.ts", "bind");
        if (options.normal) {
            api.mapModule(project, "app", "dependency:tasks", "owner", "index.ts");
        }
    }
    return api.checkSource(project);
}

test("only a selected suspension reaches its registered package body, also through a function value", () => {
    const normal = withInstallation({ normal: true });
    assert.ok(normal.assembly?.program, JSON.stringify(normal.diagnostics));
    assert.equal(api.installation(normal.assembly?.program, 0), "unused");
    for (const live of [false, true]) {
        for (const indirect of [false, true]) {
            for (const missing of [false, true]) {
                const result = withInstallation({ live, indirect, missing });
                assert.ok(result.assembly?.program, JSON.stringify([result.issue, result.limit, result.diagnostics]));
                assert.equal(api.installation(result.assembly?.program, 0), "unused");
                assert.equal(
                    api.installation(result.assembly?.program, 1),
                    missing ? "Missing driver install" : "attach",
                );
            }
        }
    }
});

test("a registered installer must implement the closed owned handoff even if the program does not call it", () => {
    for (const install of [
        installWait.replace("owned<Accept>", "Accept"),
        installWait.replace("Live | null", "Live"),
        installWait.replace("never", "detach"),
        installWait.replace("owned<Accept>", "owned<once<Accept>>"),
        installWait.replace("owned<Delivery>", "owned<Action>"),
        installWait.replace("attach(", "attach<T>("),
        installWait.replace("):origins<Action, never>", "):void").replace("return ():void => {};", ""),
    ]) {
        const result = withInstallation({ install });
        assert.deepEqual(
            [...result.diagnostics].map(row => row.code),
            ["EXTERNAL02"],
            install,
        );
    }
});

function frameProgram(source, registration = frameSource, normal = false, reporter = reportSource) {
    const project = api.createProject(false);
    api.limitSource(project, 24, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(source));
    api.addRoot(project, "app", "entry.ts");
    addExecutor(api, project);
    if (registration === "package") {
        const file = new URL("../../../../../libs/common/src/tasks/frame.ts", import.meta.url);
        api.addModule(project, "owner", "tasks/frame.ts", readFileSync(file));
        api.addModule(project, "owner", "executor/turns.ts", Buffer.from("export type Action = () => void;"));
        api.addModule(
            project,
            "owner",
            "executor/loop.ts",
            Buffer.from(`
            export function enter(poll: owned<() => boolean>, end: owned<() => void>, main: boolean, independent: boolean): uint64 { return 1; }
            export function worker(): void {}
            export function reportUncaught(error: owned<Error>, task: boolean): void {}
            export function stop(ticket: uint64): void {}
            export function port(): uint64 { return 0; }
            export function post(posts: uint64, ticket: uint64): void {}
        `),
        );
        api.addDriver(project, "frame", "owner", "tasks/frame.ts", "frame");
        api.addDriver(project, "report", "owner", "executor/loop.ts", "reportUncaught");
    } else if (registration !== null) {
        addFrame(api, project, registration, reporter);
        if (normal) {
            api.mapModule(project, "app", "other:root", "driver", "public.ts");
            api.mapModule(project, "app", "other:report", "driver", "frame.ts");
        }
    }
    return api.checkSource(project);
}

function selectedFrame(source, registration, normal = false) {
    const result = frameProgram(source, registration, normal);
    assert.ok(result.assembly?.program, JSON.stringify([result.issue, result.limit, result.diagnostics]));
    return api.rootFrame(result.assembly?.program, 0);
}

test("one root entry for exposed work, none for a child's private wait or ordinary call", () => {
    const chain = `
        async function leaf(): Task<void> {}
        async function mid(): Task<void> { await leaf(); }
    `;
    for (const root of [
        "export async function run(): Task<void> { await mid(); }",
        "export function run(): { job: Task<void> } { return { job: mid() }; }",
    ]) {
        assert.equal(selectedFrame(chain + root, null), "Missing driver frame");
        assert.equal(selectedFrame(chain + root, frameSource), "accept");
    }
    for (const registration of [null, frameSource]) {
        assert.equal(
            selectedFrame(chain + "export function run(): void { const child = mid(); }", registration),
            "unused",
        );
    }
    const ordinary = `
        import { admit } from "other:root";
        export function run():void {
            const rights = admit(():boolean|null => true, ():void => {}, false);
            rights.stop();
        }`;
    assert.equal(selectedFrame(ordinary, frameSource, true), "unused");
});

test("a kept task owns a root while the following direct await stays on the current chain", () => {
    function marks(source) {
        const result = frameProgram(source);
        assert.ok(result.assembly?.program, JSON.stringify([result.issue, result.limit, result.diagnostics]));
        return api.retainedCalls(result.assembly?.program, 0);
    }
    const callbacks = "first: () => Task<void>, second: () => Task<void>";
    assert.equal(
        marks(`export async function run(${callbacks}): Task<void> {
        const saved = first(); await second(); await move(saved);
    }`),
        "R-",
    );
    assert.equal(marks(`export function run(${callbacks}): Task<void> { return first(); }`), "-");
    assert.equal(marks(`export function run(${callbacks}): void { first(); }`), "-");
    assert.equal(marks(`export function run(${callbacks}): { job: Task<void> } { return { job: first() }; }`), "R");
    assert.equal(
        marks(`async function immediate(): Task<void> {}
        export function run(): void { const saved = immediate(); }`),
        "-",
    );
});

test("ending a list of tasks in a producer uses the selected task executor for the list and the sequence", () => {
    const source = `
        import { Sequence } from "lang:sequences";
        async function child(): Task<void> {}
        async function start(): Task<void> { await child(); }
        function* items(tasks: owned<Task<void>[]>): Sequence<int32> {
            try { tasks.clear(); } catch (error) { yield 1; }
            yield 2;
        }
        export function run(): void {
            for (const n of items([start()])) { break; }
        }`;
    for (const [input, expected] of [
        [source, "TLCS"],
        [source.replace("await child();", ""), "----"],
    ]) {
        const checked = frameProgram(input, "package");
        assert.ok(checked.assembly?.program, JSON.stringify([checked.issue, checked.limit, checked.diagnostics]));
        const program = checked.assembly?.program;
        assert.equal(api.taskCleanup(program, body(program, "start"), body(program, "items")), expected);
    }
});

test("advancing and closing use the executor of just the selected sequence producers", () => {
    const source = `
        import { drop } from "lang:classes";
        import { Sequence } from "lang:sequences";
        async function ready(): Task<void> {}
        async function start(): Task<void> { await ready(); }
        class Bad { @drop end(this: mut<Bad>): void { const t = start(); } }
        function* items(xs: owned<Bad[]>): Sequence<int32> { yield 1; }
        function* plain(): Sequence<int32> { yield 2; }
        function consume(xs: owned<Sequence<int32>>): void { for (const n of move(xs)) { break; } }
        export function run(): void { consume(items([new Bad()])); }
        export function other(): void { consume(plain()); }
    `;
    function check(text, entry, producer, expected) {
        const checked = frameProgram(text, "package");
        assert.ok(checked.assembly?.program, JSON.stringify([checked.issue, checked.limit, checked.diagnostics]));
        const program = checked.assembly?.program;
        assert.equal(api.producerExecutor(program, entry, body(program, producer), body(program, "consume")), expected);
    }
    check(source, 0, "items", "PEC");
    check(source, 1, "plain", "---");
    check(source.replace("await ready();", ""), 0, "items", "---");
});

test("the owner reaches a pending root through both package calls to poll and end", () => {
    const pending = `
        import { attr, native } from "lang:attributes";
        attr(native({thread:"any", requires:"nothing", reenters:false, fails:false}));
        declare function child(): Task<void>;
        async function f(): Task<int32> { await child(); return 1; }
        export function g(): void { const t = f(); }
    `;
    function check(source, expected) {
        const checked = frameProgram(source, "package");
        assert.ok(checked.assembly?.program, JSON.stringify([checked.issue, checked.limit, checked.diagnostics]));
        assert.equal(api.frameExecutor(checked.assembly?.program, 0), expected);
        return checked.assembly?.program;
    }
    assert.equal(api.retainedCalls(check(pending, "V-V-RF"), 0), "R");
    check("export function g(child: () => Task<int32>): void { const t = child(); }", "V-V-RF");
    check("export function g(child: () => Task<void>): void { child(); }", "V-V-RF");
    check(
        pending.replace("function g(): void { const t = f(); }", "function g(): Task<int32> { return f(); }"),
        "V-V-RF",
    );
    check("export async function g(): Task<int32> { return 1; }", "------");
    check("export function g(): void {}", "unused");
});

test("a synchronous owner selects a frame at a possibly pending call even without an outside task result", () => {
    const source = "export function run(first: () => Task<void>): void { const saved = first(); }";
    assert.equal(selectedFrame(source, null), "Missing driver frame");
    assert.equal(selectedFrame(source, frameSource), "accept");
    const unused = `function hidden(first: () => Task<void>): void { const t = first(); }
        export function run(): void {}`;
    assert.equal(selectedFrame(unused, null), "unused");
});

test("a background call hands off once and a reached handoff value selects the same frame", () => {
    const prefix = `
        import { attr, native } from "lang:attributes";
        attr(native({runtime:"task.background",thread:"program",executor:"caller",
            requires:"nothing", reenters:false, fails:true}), {task:native({keeps:true})});
        declare function hand(task:owned<Task<void>>): () => void;
    `;
    const direct =
        prefix +
        `export function run(first: () => Task<void>): void {
        const stop = hand(first()); stop();
    }`;
    const saved =
        prefix +
        `export function run(first: () => Task<void>): void {
        const task = first(); const stop = hand(move(task)); stop();
    }`;
    const value = prefix + `export function run(): void { const transfer = hand; }`;
    for (const source of [direct, saved, value]) {
        assert.equal(
            api.backgroundReport(frameProgram(source, frameSource, false, null).assembly?.program, 0),
            "unused",
        );
        assert.equal(api.frameExecutor(frameProgram(source, "package").assembly?.program, 0), "V-V-RF");
        assert.equal(selectedFrame(source, null), "Missing driver frame");
        assert.equal(selectedFrame(source, frameSource), "accept");
    }
    assert.equal(api.retainedCalls(frameProgram(direct).assembly?.program, 0), "---");
    assert.equal(api.retainedCalls(frameProgram(saved).assembly?.program, 0), "R--");
    assert.equal(selectedFrame(prefix + "export function run(): void {}", null), "unused");
});

test("the distributed frame body checks against the owner loop surface and returns two closed rights", () => {
    assert.equal(selectedFrame("export async function run(): Task<void> {}", "package"), "frame");
});

test("a reached background statement selects both the frame and the private admission reporter", () => {
    const entry = "async function work(): Task<void> {} export function run(): void { work(); }";
    assert.equal(selectedFrame(entry, null), "Missing driver frame");
    assert.equal(selectedFrame(entry, frameSource), "accept");
    assert.equal(selectedFrame(entry, "package"), "frame");
    assert.equal(api.backgroundReport(frameProgram(entry).assembly?.program, 0), "notify");
    assert.equal(api.backgroundReport(frameProgram(entry, "package").assembly?.program, 0), "reportUncaught");
    assert.equal(
        api.backgroundReport(frameProgram(entry, frameSource, false, null).assembly?.program, 0),
        "Missing driver report",
    );
});

test("no implicit report call for a retained task, an unreached statement or an ordinary call to the reporter", () => {
    for (const source of [
        "export function run(first: () => Task<void>): void { const saved = first(); }",
        "function hidden(first: () => Task<void>): void { first(); } export function run(): void {}",
        "export async function run(): Task<void> {}",
    ]) {
        assert.equal(
            api.backgroundReport(frameProgram(source, frameSource, false, null).assembly?.program, 0),
            "unused",
        );
        assert.equal(api.backgroundReport(frameProgram(source).assembly?.program, 0), "unused");
    }
    const ordinary =
        'import { notify } from "other:report"; export function run(error: owned<Error>): void { notify(move(error), true); }';
    const direct = frameProgram(ordinary, frameSource, true);
    assert.ok(direct.assembly?.program, JSON.stringify([direct.issue, direct.limit, direct.diagnostics]));
    assert.equal(api.backgroundReport(direct.assembly?.program, 0), "unused");
});

test("the driver rejects malformed reporters before selection", () => {
    for (const reporter of [
        reportSource.replace("owned<Error>", "Error"),
        reportSource.replace("owned<Error>", "owned<string>"),
        reportSource.replace("task: boolean", "task: int32"),
        reportSource.replace("task: boolean", "task: owned<boolean>"),
        reportSource.replace(", task: boolean", ""),
        reportSource.replace("notify(", "notify<T>("),
        reportSource.replace("void {}", "boolean { return false; }"),
        reportSource.replace("function", "async function").replace("void {}", "Task<void> {}"),
    ]) {
        const result = frameProgram("export function run(): void {}", frameSource, false, reporter);
        assert.deepEqual(
            [...result.diagnostics].map(row => row.code),
            ["EXTERNAL02"],
            reporter,
        );
    }
});

test("frame rejects an executor-dependent wake after the selected call graph closes", () => {
    const dependent =
        frameSource.replace("const wake: Notice = (): void => {};", "const wake: Notice = (): void => { signal(); };") +
        `
        import { attr, native } from "lang:attributes";
        attr(native({thread:"any", executor:"caller", requires:"nothing", reenters:false, fails:false}));
        declare function signal():void;
    `;
    assert.equal(
        selectedFrame("export async function root(): Task<void> {}", dependent),
        "Frame wake requires an executor",
    );
});

test("invalid frame signatures are refused even when unused", () => {
    for (const registration of [
        frameSource.replace("Action & Send", "Action"),
        frameSource.replace("Action & Send", "once<Action> & Send"),
        frameSource.replace("owned<() => boolean | null>", "owned<() => boolean>"),
        frameSource.replace("owned<Action>", "Action"),
        frameSource.replaceAll("stop:", "retire:"),
        frameSource.replace("Rights, never", "Rights, end"),
        frameSource.replace("independent: boolean", "independent: int32"),
        frameSource.replace("accept(", "accept<T>("),
    ]) {
        const result = frameProgram("export function run():void {}", registration);
        assert.deepEqual(
            [...result.diagnostics].map(row => row.code),
            ["EXTERNAL02"],
            registration,
        );
    }
});
