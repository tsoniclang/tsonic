import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, exercise, run, text } from "../../support/project.mjs";
import { foreign } from "../../support/foreign.mjs";
import { traced } from "../../support/trace.mjs";

const build = (source, options) =>
    compile({ "main.ts": source }, { names: ["run"], settings: { autoImport: ["lang:all"] }, ...options });
const plain = "async function save(): Task<int32> { return 3; }\n";
const sourceOf = output => output.modules.map(name => text(output, name)).join("\n");

test("a live task must be awaited or given away before ordinary release", () => {
    for (const body of [
        "const pending = save();",
        "let first = save(); first = save(); return move(first);",
        "const pending = save(); move(pending);",
    ]) {
        const type = body.includes("return") ? "Task<int32>" : "void";
        const { stderr } = build(plain + "export function run(): " + type + " {\n    " + body + "\n}", {
            reject: /JS_ASYNC01/,
        });
        assert.match(stderr, /Await this task/);
        assert.match(stderr, /main.ts:3:/);
    }
});

test("ordinary exits must not discard a live task", () => {
    for (const source of [
        "export function run(): void { { const t = save(); return; } }",
        "export function run(): void { while (true) { const t = save(); break; } }",
        "export function run(n: int32): void { for (let i: int32 = 0; i < n; i += 1) { const t = save(); continue; } }",
        "export function run(t: owned<Task<int32>>): void {}",
        "function look<T>(x: T): void {} export function run(): void { look<Task<int32>>(save()); }",
        "class Box { @drop end(this: mut<Box>): void { const t = save(); } } export function run(): void { const b = new Box(); }",
    ]) {
        build(plain + source, { reject: /JS_ASYNC01/ });
    }
});

test("a nested task cannot be a JavaScript result", () => {
    build(
        `async function inner(): Task<int32> { return 7; }
async function outer(): Task<Task<int32>> { return inner(); }
export async function run(): Task<int32> {
    const pair: Task<Task<int32>> = outer();
    const item: Task<int32> = await move(pair);
    return await move(item);
}`,
        { reject: /JS_ASYNC02/ },
    );
});

test("only a callable property of the emitted object participates in promise resolution", () => {
    for (const source of [
        plain + "export async function run(): Task<Task<int32>> { return save(); }",
        plain + "export async function* run(): AsyncSequence<Task<int32>> { yield save(); }",
        "class Box { then: () => int32; constructor() { this.then = () => 7; } } export async function run(): Task<Box> { return new Box(); }",
    ]) {
        build(source, { reject: /JS_ASYNC02/ });
    }
    // The interface dispatch slot is $m0. Promise resolution only sees properties named then.
    const view = build(
        `interface View { then(): int32; }
        class Box implements View { then(): int32 { return 7; } }
        export async function run(): Task<View> { return new Box(); }
        export async function use(): Task<int32> { const x = await run(); return x.then(); }`,
        { names: ["run", "use"] },
    );
    exercise(view, "assert.equal((await api.run()).then, undefined); assert.equal(await api.use(), 7);");
    const output = build(
        "class Plain { then(): int32 { return 7; } } async function make(): Task<Plain> { return new Plain(); } export async function run(): Task<int32> { const p = await make(); return p.then(); }",
    );
    exercise(output, "assert.equal(await api.run(), 7);");
});

test("an unread transferred producer ends its input on normal loss and caller failure", () => {
    const output = traced(
        `
        class Box {
            code: int32;
            constructor(code: int32) { this.code = code; }
            @drop end(this: mut<Box>): void { note(this.code); }
        }
        async function* rows(item: owned<Box>): AsyncSequence<int32> { note(9); yield item.code; }
        function pass(it: owned<AsyncSequence<int32>>): AsyncSequence<int32> { return move(it); }
        export function run(fail: boolean): void {
            const pending = pass(rows(new Box(3)));
            note(1);
            if (fail) throw new Error("caller");
        }
        export function give(): AsyncSequence<int32> { return pass(rows(new Box(4))); }
    `,
        ["run", "give"],
        `
        api.run(false); events(1, 3);
        assert.throws(() => api.run(true), /caller/); events(1, 3);
        const unread = api.give();
        events();
        const close = unread.return(2);
        events(4);
        assert.deepEqual(await close, {done:true, value:2});
        await unread.return(); events();
        const started = api.give();
        assert.deepEqual(await started.next(), {done:false, value:4}); events(9);
        await started.return(); events(4);
    `,
    );
    assert.match(sourceOf(output), /guardInputs/);
});

test("a producer with no input end stays a native generator without a guard or priming", () => {
    const output = build("export async function* run(n: owned<int32>): AsyncSequence<int32> { yield n; }");
    const source = sourceOf(output);
    assert.match(source, /async function\s*\*\s*run\(/);
    assert.doesNotMatch(source, /guardInputs|returnIterator|\.next\(/);
    assert.doesNotMatch(source, /closeInputs|closeWait|retainTask/);
    exercise(output, "assert.deepEqual(await api.run(3).next(), {done:false,value:3});");
});

test("an observer protects a stored input while another task takes a turn", () => {
    const direct = build(plain + "export async function run(): Task<int32> { return await save(); }");
    assert.match(sourceOf(direct), /async function run\(/);
    assert.doesNotMatch(sourceOf(direct), /observed|\.catch\(|startTask/);
    assert.doesNotMatch(text(direct, direct.manifest.exports[0].module), /retainTask/);
    const output = build(`
        async function fails(): Task<int32> { throw new Error("early"); }
        async function waits(n: owned<int32>): Task<int32> { return n; }
        async function both(a: owned<Task<int32>>, b: owned<Task<int32>>): Task<int32> {
            const n = await move(b);
            try { return await move(a); } catch { return n; }
        }
        export async function run(): Task<int32> { return await both(fails(), waits(20)); }
    `);
    assert.equal(text(output, output.manifest.exports[0].module).match(/observed\((?:fails|waits)\(/g)?.length, 2);
    exercise(
        output,
        `
        assert.equal(await api.run(), 20);
    `,
    );
});

test("the abandoned task finishes on an exceptional exit and releases a late result", () => {
    traced(
        `
        class Box { @drop end(this: mut<Box>): void { note(3); } }
        async function tick(): Task<void> {}
        async function make(): Task<Box> { await tick(); note(2); return new Box(); }
        export function run(): void { const t = make(); note(1); throw new Error("caller"); }
    `,
        ["run"],
        `
        assert.throws(() => api.run(), /caller/); events(1);
        await new Promise(setImmediate); events(2, 3);
    `,
    );
});

test("a waiting loop waits for return and fails with the close error, also after a failed body", () => {
    traced(
        `
        async function* rows(): AsyncSequence<int32> {
            try { yield 3; } finally { note(4); throw new Error("closing"); }
        }
        export async function run(throws: boolean): Task<void> {
            for await (const item of rows()) {
                note(item);
                if (throws) throw new Error("body");
                break;
            }
        }
    `,
        ["run"],
        `
        for (const flag of [true, false]) {
            await assert.rejects(api.run(flag), {message: "closing"});
            events(3, 4);
        }
    `,
    );
});

test("a waiting loop whose body and close cannot both fail is a native for await", () => {
    const output = traced(
        `
        async function* rows(): AsyncSequence<int32> { try { yield 3; yield 5; } finally { note(4); } }
        export async function run(): Task<void> {
            for await (const item of rows()) {
                note(item);
                break;
            }
        }
    `,
        ["run"],
        "await api.run(); events(3, 4);",
    );
    assert.match(sourceOf(output), /for await \(const /);
    assert.doesNotMatch(sourceOf(output), /\.return\(/);
});

test("a background error is uncaught even after main returned", () => {
    const output = compile({
        "main.ts":
            'async function bad(): Task<void> { throw new Error("background failed"); } export function main(): void { bad(); }',
    });
    assert.doesNotMatch(sourceOf(output), /observed|\.catch\(/);
    assert.match(run(output.cwd, ["out/start.mjs"], { status: 1 }).stderr, /Error: background failed/);
});

test("an unreachable operation creates no async diagnostic, observer or suspension", () => {
    const output = build(`
        const SLOW: boolean = false;
        async function slow(): Task<int32> { return 2; }
        async function nested(): Task<Task<int32>> { return slow(); }
        async function* stream(): AsyncSequence<int32> { yield 7; }
        export async function run(): Task<int32> {
            if (SLOW) {
                slow();
                const t = slow();
                for await (const item of stream()) { await slow(); }
                return await await nested();
            }
            return SLOW ? await slow() : 1;
        }
    `);
    assert.doesNotMatch(sourceOf(output), /\b(?:slow|nested|stream|observed)\(|\bawait\b/);
    exercise(output, "assert.equal(await api.run(), 1);");
});

function reports(output, expected) {
    const { stderr } = run(output.cwd, ["--unhandled-rejections=strict", "out/start.mjs"], { status: expected });
    assert.equal(stderr.match(/^Error: forwarded failure$/gm)?.length ?? 0, expected, stderr);
}

test("a forwarded background task reports each failure exactly once", async () => {
    const { examples } = await import("../../support/run-text.mjs");
    const cases = await examples("concurrency/async/background");
    const programs = Object.entries(cases).filter(([name]) => name.startsWith("forward-"));
    assert.deepEqual(programs.map(([name]) => name).sort(), [
        "forward-argument",
        "forward-release",
        "forward-return",
        "forward-storage",
        "forward-twice",
    ]);
    for (const [name, { source }] of programs) {
        const output = compile(
            { "main.ts": source },
            {
                settings: { autoImport: ["lang:all"] },
                dependencies: { "@tsonic/common": "*" },
            },
        );
        if (name === "forward-return") {
            assert.doesNotMatch(sourceOf(output), /observed\(/);
        }
        if (name === "forward-storage") {
            assert.match(sourceOf(output), /observed\(fail\(\)\)/);
        }
        reports(output, 1);
    }
});

test("a background call can return an observed promise from another owner", () => {
    const fail = 'async function fail(): Task<void> { throw new Error("forwarded failure"); }';
    const pass = "function pass(t: owned<Task<void>>): Task<void> { return move(t); }";
    for (const [declarations, body] of [
        ["class Box { give(): Task<void> { return pass(fail()); } }", "new Box().give();"],
        [
            "interface Give { give(): Task<void>; } class Box implements Give { give(): Task<void> { return pass(fail()); } }",
            "const box: Give = new Box(); box.give();",
        ],
        ["function apply(f: (t: owned<Task<void>>) => Task<void>): void { f(fail()); }", "apply(pass);"],
        ["function start(yes: boolean): void { yes ? pass(fail()) : fail(); }", "start(true);"],
        ["function start(yes: boolean): void { yes ? pass(fail()) : fail(); }", "start(false);"],
        [
            'import { replace } from "lang:storage"; class Box { t: Task<void> | null; constructor() { this.t = fail(); } }',
            "let box = new Box(); const t = replace(box.t, null); if (t !== null) pass(move(t));",
        ],
        ["", "let a: Task<void>[] = [fail()]; const t = a.pop(); if (t !== null) pass(move(t));"],
        [
            'import { Map } from "common:collections";',
            'let m = new Map<string, Task<void>>(); const old = m.replace("t", fail()); if (old !== null) pass(move(old)); const t = m.remove("t"); if (t !== null) pass(move(t));',
        ],
    ]) {
        reports(
            compile(
                {
                    "main.ts": [declarations, fail, pass, "export function main(): void { " + body + " }"].join("\n"),
                },
                { dependencies: { "@tsonic/common": "*" } },
            ),
            1,
        );
    }
});

test("a native call can return a promise already observed by the library", () => {
    const output = foreign(
        'import { send } from "./foreign.js"; export function main(): void { send(); }',
        undefined,
        [{ declaration: "send(): Task<void>", rules: { fails: true } }],
        {
            native: `
            export function send() {
                const task = Promise.reject(new Error("forwarded failure"));
                task.catch(() => {});
                return task;
            }
        `,
        },
    );
    reports(output, 1);
});

test("later awaits still see both early failures of forwarded tasks", () => {
    const output = build(`
        async function fail(n: owned<int32>): Task<int32> { throw new Error(\`failed \${n}\`); }
        function pass(n: int32): Task<int32> { return fail(n); }
        async function tick(): Task<void> {}
        export async function run(): Task<string> {
            const a = pass(1);
            const b = pass(2);
            let message = "";
            await tick();
            try { await move(a); } catch (e) { message = e.message; }
            try { await move(b); } catch (e) { message += e.message; }
            return message;
        }
    `);
    assert.equal(text(output, output.manifest.exports[0].module).match(/retainTask\(/g)?.length, 2);
    exercise(
        output,
        `
        assert.equal(await api.run(), "failed 1failed 2");
    `,
        {
            env: { NODE_OPTIONS: "--unhandled-rejections=strict" },
        },
    );
});

test("a required task field in a whole owner is lost at ordinary release", () => {
    const item = "class Item {\n    job: Task<int32>;\n    constructor() { this.job = save(); }\n}\n";
    const box = "class Box { item: Item; constructor() { this.item = new Item(); } }\n";
    for (const type of ["Item", "Box"]) {
        const { stderr } = build(
            plain + item + box + "export function run(): void {\n    const owner = new " + type + "();\n}",
            { reject: /JS_ASYNC01/ },
        );
        assert.match(stderr, /make field 'job' nullable, move the task out and restore null before awaiting it/);
        assert.match(stderr, /main.ts:9:1 JS_ASYNC01/);
        assert.match(stderr, /related .*main.ts:3:/);
    }
    const record = build(plain + "export function run(): void { const r: { job: Task<int32> } = { job: save() }; }", {
        reject: /JS_ASYNC01/,
    });
    assert.match(record.stderr, /field 'job'/);
    const other = compile(
        {
            "other.ts": plain + "export " + item,
            "main.ts": 'import { Item } from "./other"; export function run(): void { const x = new Item(); }',
        },
        { names: ["run"], reject: /JS_ASYNC01/ },
    );
    assert.match(other.stderr, /field 'job'/);
    assert.match(other.stderr, /main\.ts:1:85 JS_ASYNC01/);
    assert.match(other.stderr, /related other\.ts:3:5/);
});

test("only a certain field release requires moving out the task", () => {
    const item = "class Item { job: Task<int32>; constructor() { this.job = save(); } }\n";
    const moved = build(
        plain +
            item +
            `
        export async function run(): Task<int32> {
            let x: { job: Task<int32> | null } = { job: save() };
            const t = move(x.job);
            x.job = null;
            if (t === null) return 0;
            return await move(t);
        }`,
    );
    exercise(moved, "assert.equal(await api.run(), 3);");
    for (const [type, value, imports = ""] of [
        ["Task<int32> | null", "null"],
        ["Task<int32>[]", "[]"],
        ["Map<int32, Task<int32>>", "new Map<int32, Task<int32>>()", 'import { Map } from "common:collections";'],
        ["Item | int32", "3"],
        ["() => Task<int32>", "() => save()"],
    ]) {
        build(
            imports +
                plain +
                item +
                "export function run(): void { const r: { job: " +
                type +
                " } = { job: " +
                value +
                " }; }",
            { dependencies: { "@tsonic/common": "*" } },
        );
    }
    build(
        plain +
            item.replace("class Item {", "class Item { @drop end(this: mut<Item>): void {}") +
            "export function run(): void { const x = new Item(); }",
    );
    build(plain + item + 'export function run(): void { const x = new Item(); throw new Error("early"); }');
});

test("a provider rejection is captured only at the delivering await", () => {
    const output = foreign(
        `
        import { pending, change } from "./foreign.js";
        export async function run(): Task<string> {
            const task = pending();
            await change();
            try { return await move(task); } catch (error) { return error.message; }
        }
    `,
        ["run"],
        [
            { declaration: "pending(): Task<string>", rules: { fails: true } },
            { declaration: "change(): Task<void>", rules: { fails: true } },
        ],
        {
            native: `
        const error = new Error("early");
        export function pending() { return Promise.reject(error); }
        export async function change() { await null; error.message = "late"; }
    `,
        },
    );
    exercise(
        output,
        `
        assert.equal(await api.run(), "late");
    `,
    );
});

test("a producer ends all unrequested inputs and the last failing end displaces the caller error", () => {
    traced(
        `
        async function* rows(a: owned<Sequence<int32>>, b: owned<Sequence<int32>>): AsyncSequence<int32> {
            note(9);
            yield 1;
        }
        export function run(a: owned<Sequence<int32>>, b: owned<Sequence<int32>>): void {
            const pending = rows(move(a), move(b));
            throw new Error("caller");
        }
    `,
        ["run"],
        `
        function started(code) {
            function* items() {
                try { yield code; }
                finally { log.push(code); throw new Error("end " + code); }
            }
            const sequence = items();
            sequence.next();
            return sequence;
        }
        assert.throws(() => api.run(started(1), started(2)), /end 1/);
        events(2, 1);
    `,
    );
});

test("async work and both sequence protocols retain their own finalizers at the boundary", () => {
    traced(
        `
        export function* rows(): Sequence<int32> { try { yield 2; } finally { note(1); } }
        export async function* lines(): AsyncSequence<int32> { try { yield 3; } finally { note(2); } }
        export async function read(): Task<int32> { try { return 4; } finally { note(3); } }
    `,
        ["rows", "lines", "read"],
        `
        for (const item of api.rows()) { assert.equal(item, 2); break; }
        events(1);
        for await (const item of api.lines()) { assert.equal(item, 3); break; }
        events(2);
        assert.equal(await api.read(), 4);
        events(3);
    `,
    );
});

test("a task discarded in a finalizer is refused, including under another finalizer", () => {
    for (const body of ["const t = save();", "try {} finally { const t = save(); }"]) {
        const { stderr } = build(
            plain +
                `export function run(): Task<int32> {
            try { return save(); } finally {
                ${body}
            }
        }`,
            { reject: /JS_ASYNC01/ },
        );
        assert.match(stderr, /main.ts:4:\d+ JS_ASYNC01/);
    }
    const kept = build(
        plain +
            `export function run(): Task<int32> {
        try { return save(); } finally { try { throw new Error("local"); } catch (e) {} }
    }`,
    );
    exercise(kept, "assert.equal(await api.run(), 3);");
    const lost = build(
        plain +
            `export function run(): Task<int32> {
        try { return save(); } finally { throw new Error("escape"); }
    }`,
    );
    exercise(lost, 'assert.throws(() => api.run(), { message: "escape" });');
});

test("a nested provider promise is refused at the call without a later await", () => {
    for (const [type, body] of [
        ["void", "outer();"],
        ["Task<Task<int32>>", "return outer();"],
    ]) {
        const { stderr } = foreign(
            `import { outer } from "./foreign.js";
            export function run(): ${type} {
                ${body}
            }`,
            ["run"],
            [{ declaration: "outer(): Task<Task<int32>>", rules: { fails: true } }],
            { native: "export function outer() { return Promise.resolve(Promise.resolve(3)); }", reject: /JS_ASYNC02/ },
        );
        assert.match(stderr, /main.ts:3:\d+ JS_ASYNC02/);
    }
});

test("only an async return reaching the caller can unwrap its result", () => {
    for (const body of ['throw new Error("stop");', 'try { return save(); } finally { throw new Error("stop"); }']) {
        const output = build(plain + `export async function run(): Task<Task<int32>> { ${body} }`);
        exercise(output, 'await assert.rejects(api.run(), { message: "stop" });');
    }
    const { stderr } = build(
        plain +
            `export async function run(): Task<Task<int32>> {
        try {
            return save();
        } finally {}
    }`,
        { reject: /JS_ASYNC02/ },
    );
    assert.match(stderr, /main.ts:4:\d+ JS_ASYNC02/);
});

test("a temporary receiver ends before the first request and on failed source evaluation", () => {
    traced(
        `
        import { drop } from "lang:classes";
        async function* rows(): AsyncSequence<int32> { note(3); yield 4; }
        class Source {
            readonly fail: boolean;
            constructor(fail: boolean) { this.fail = fail; }
            values(): AsyncSequence<int32> {
                note(1);
                if (this.fail) throw new Error("source");
                return rows();
            }
            @drop end(this: mut<Source>): void { note(2); }
        }
        export async function run(fail: boolean): Task<void> {
            for await (const n of new Source(fail).values()) note(n);
        }
        `,
        ["run"],
        `await api.run(false); events(1, 2, 3, 4);
         await assert.rejects(api.run(true), { message: "source" }); events(1, 2);`,
    );
});
