import { inlineDeclarations } from "../build.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

function threadAndPoolTests(compile, client, whole) {
    test("a pool job is one owned transferable consuming call with the task result", () => {
        const native = "export declare function start<T extends Send>(job: owned<once<() => T> & Send>): Task<T>;";
        const entry = 'import { start } from "./native.ts"; export function run(): void { start<int32>(() => 4); }';
        const facts = {
            ...whole,
            fails: true,
            failslater: true,
            failsclose: true,
            reenters: false,
            types: [{ takes: "any" }],
            inputs: [{ keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }],
        };
        const named = [{ name: "start", id: "worker", facts }];
        const program = compile(entry, { native, named });
        assert.equal(client().runtimeRole(program, 0), null);
        assert.equal(client().entryFailure(program), true);
        assert.equal(client().executionFailure(program), true);
        assert.equal(client().closeFailure(program), true);
        for (const extra of ["repeated", "overlapping"]) {
            const input = facts.inputs[0];
            const inputs = [{ ...input, calls: [...input.calls, extra] }];
            compile(entry, { native, named: [{ ...named[0], facts: { ...facts, inputs } }], refused: ["EXTERNAL02"] });
        }
    });

    test("the thread handle stores one result and join consumes it", () => {
        const native = `export declare class Thread<T extends Send> implements Unsafe<Send> {
            join(this: owned<Thread<T>>): T;
        }
        export declare function spawn<T extends Send>(job: owned<once<() => T> & Send>): Thread<T>;`;
        const named = [
            {
                name: "Thread",
                id: "thread",
                facts: { category: "owner", release: "platform", types: [{ takes: "any", storage: "pending" }] },
            },
            {
                name: "Thread.join",
                id: "join",
                facts: { ...whole, fails: true, reenters: false, receiver: { escapes: "result" }, inputs: [] },
            },
            {
                name: "spawn",
                id: "spawn",
                facts: {
                    ...whole,
                    fails: true,
                    reenters: false,
                    types: [{ takes: "any" }],
                    inputs: [
                        { keeps: true, escapes: "result", calls: ["during", "later", "foreign"], accepts: "native" },
                    ],
                },
            },
        ];
        const prefix = 'import { spawn } from "./native.ts"; ';
        const program = compile(
            prefix + "export function run():int32 {const t=spawn<int32>(()=>42);return move(t).join();}",
            { native, named },
        );
        const id = "source:app/native.ts#" + inlineDeclarations(native, named).indexOf("export declare class Thread");
        assert.equal(client().hiddenContent(program, id), "pending");
        compile(prefix + "export function run():void {const t=spawn<void>(()=>{});move(t).join();}", { native, named });
        compile(prefix + "export function run():void {const t=spawn<void>(()=>{});move(t).join();move(t).join();}", {
            native,
            named,
            refused: ["LOCAL01"],
        });
    });
}

function runtimeRoleTests(compile, whole) {
    test("package types and operations are unknown as runtime roles", () => {
        for (const runtime of ["thread.handle", "io.endpoint", "io.lease"]) {
            const native = "export declare class Resource {}";
            const entry = 'import { Resource } from "./native.ts"; export function run(x: Resource): void {}';
            const facts = { category: "owner", release: "platform", runtime };
            compile(entry, { native, named: [{ name: "Resource", id: "resource", facts }], refused: ["ATTR03"] });
        }
        const native = "export declare function wait(): void;";
        const entry = 'import { wait } from "./native.ts"; export function run(): void { wait(); }';
        for (const runtime of [
            "thread.spawn",
            "thread.join",
            "io.adopt",
            "io.acquire",
            "io.file",
            "io.descriptor",
            "io.standard",
            "io.close",
            "task.spawn",
            "task.microtask",
            "loop.idle",
            "timer.start",
            "diagnostics.stack",
            "pointer.view",
            "pointer.edit",
            "pointer.heapAllocate",
            "pointer.freeBlock",
            "failure.damaged",
            "failure.detail",
            "io.ready",
            "io.reference",
            "unlisted",
        ]) {
            compile(entry, {
                native,
                named: [{ name: "wait", id: "poll", facts: { ...whole, runtime, inputs: [] } }],
                refused: ["ATTR03"],
            });
        }
    });
}

export function suspensionTests(compile, client, whole) {
    threadAndPoolTests(compile, client, whole);
    runtimeRoleTests(compile, whole);

    test("background takes one kept task and returns an ordinary local stop action", () => {
        const native = "export declare function hand(task: owned<Task<void>>): () => void;";
        const facts = {
            ...whole,
            runtime: "task.background",
            executor: "caller",
            thread: "program",
            fails: true,
            reenters: false,
            inputs: [{ keeps: true }],
        };
        const named = [{ name: "hand", id: "transfer", facts }];
        const entry =
            'import { hand } from "./native.ts"; export function run(task: owned<Task<void>>): void { const stop = hand(move(task)); stop(); }';
        assert.equal(client().runtimeRole(compile(entry, { native, named }), 0), "task.background");
        const unused = 'import { hand } from "./native.ts"; export function run(): void {}';
        for (const declaration of [
            native.replace("owned<Task<void>>", "Task<void>"),
            native.replace("Task<void>", "Task<int32>"),
            native.replace("() => void", "once<() => void>"),
            native.replace("() => void", "(() => void) & Send"),
            native.replace("() => void", "() => boolean"),
            native.replace("() => void", "void"),
        ]) {
            compile(unused, { native: declaration, named, refused: ["EXTERNAL02"] });
        }
        const { executor, ...withoutCaller } = facts;
        for (const invalid of [
            withoutCaller,
            { ...facts, fails: false },
            { ...facts, reenters: true },
            { ...facts, thread: "any" },
            { ...facts, inputs: [{ keeps: false }] },
        ]) {
            compile(unused, { native, named: [{ ...named[0], facts: invalid }], refused: ["EXTERNAL02"] });
        }
        compile(unused, {
            native: "export declare function hand():void;",
            named: [{ ...named[0], facts: { ...facts, inputs: [] } }],
            refused: ["EXTERNAL02"],
        });
    });

    test("suspend checks both overloads and retains a repeated owner-only Boolean question", () => {
        const register = "register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>";
        const detach = "detach: owned<() => void>";
        const query = "referenced: owned<() => boolean>";
        const entry = 'import { pause } from "./native.ts"; export function run(): void {}';
        const first = { keeps: false, calls: ["during"], accepts: "native" };
        const second = { keeps: true, calls: ["later"], accepts: "native" };
        const third = { keeps: true, calls: ["later", "repeated"], accepts: "native" };
        function check(parameters, inputs, refused = [], thread = "any") {
            const native = `export declare function pause(${parameters.join(", ")}): Task<void>;`;
            const facts = {
                ...whole,
                runtime: "task.suspend",
                executor: "caller",
                thread,
                reenters: true,
                fails: true,
                failslater: true,
                failsclose: true,
                inputs,
            };
            compile(entry, { native, named: [{ name: "pause", id: "local", facts }], refused });
        }
        check([register, detach], [first, second]);
        check([register, detach], [first, second], ["EXTERNAL02"], "program");
        check([register, detach, query], [first, second, third]);
        check([register, "detach: owned<once<() => void>>"], [first, second], ["EXTERNAL02"]);
        for (const type of ["owned<() => int32>", "owned<(x: int32) => boolean>", "owned<boolean>"]) {
            check([register, detach, "referenced: " + type], [first, second, third], ["EXTERNAL02"]);
        }
        for (const calls of [["later"], ["during", "repeated"], ["later", "repeated", "overlapping"]]) {
            check([register, detach, query], [first, second, { ...third, calls }], ["EXTERNAL02"]);
        }
        check(
            [register, detach, query, query.replace("referenced", "another")],
            [first, second, third, third],
            ["EXTERNAL02"],
        );
    });
}

function nativeStorageTests(compile, client, whole) {
    test("native rest arguments share the one declared parameter rule", () => {
        const native = "export declare function under(root: string, ...paths: Slice<string>): string;";
        const named = [
            { name: "under", id: "under", facts: { ...whole, inputs: [{}, { escapes: "no", keeps: false }] } },
        ];
        compile('import { under } from "./native.ts"; export function run(): string { return under("a", "b", "c"); }', {
            native,
            named,
        });
    });

    test("described storage has exactly one proof for each type parameter", () => {
        const source = 'import { Box } from "./native.ts"; export function run(b: owned<Box<int32>>): void {}';
        function box(types, refused = [], field = "", category = "owner") {
            const copy = category === "handle" ? " implements Copy" : "";
            const native = `export declare class Box<T>${copy} { ${field} }`;
            const facts = category === "owner" ? { category, release: "platform", types } : { category, types };
            const named = [{ name: "Box", facts }];
            const program = compile(source, { native, named, refused });
            const id = "source:app/native.ts#" + inlineDeclarations(native, named).indexOf("export declare class Box");
            return { program, id };
        }
        for (const storage of ["stored", "pending", "exposed", "absent"]) {
            const { program, id } = box([{ takes: "any", storage }]);
            assert.equal(client().hiddenContent(program, id), storage);
        }
        box([{ takes: "any" }], ["EXTERNAL02"]);
        box([{ takes: "any" }], ["EXTERNAL02"], "", "handle");
        box([{ storage: "stored" }], ["EXTERNAL02"], "private item: T;");
        box([{ storage: "absent" }], ["EXTERNAL02"], "private items: T[];");
        box([{ storage: "pending" }, { storage: "absent" }], ["EXTERNAL02"]);
        box([{ storage: "unknown" }], ["ATTR03"]);
        box([{ takes: "any" }], [], "private items: T[];");
    });
}

function callbackExecutorTests(compile, client, whole) {
    test("a retained callback needs the executor of the handoff exactly when its body does", () => {
        const native = `export declare function wait():void;
            export declare function register(work:owned<()=>void>):void;`;
        const named = [
            { name: "wait", id: "wait", facts: { ...whole, executor: "caller" } },
            {
                name: "register",
                id: "register",
                facts: { ...whole, inputs: [{ accepts: "native", calls: ["later", "foreign"], keeps: true }] },
            },
        ];
        for (const needs of [true, false]) {
            const source = `import { wait, register } from "./native.ts";
                function submit(work: owned<() => void>): void { register(move(work)); }
                export function run(): void {
                    submit((): void => { ${needs ? "wait();" : ""} });
                }`;
            const program = compile(source, { native, named, executor: true });
            assert.equal(client().callbackContext(program, "register"), "caller");
            assert.equal(client().needsExecutor(program), needs);
            assert.equal(client().needsExecutorValue(program), needs);
        }
    });

    test("a fresh job or receiver supplies the callback executor without requiring one for submission", () => {
        const native = `export declare function wait():void;
            export declare function submit(job:owned<once<()=>void> & Send>):void;
            export declare class Runner { enter(this:Runner, job:owned<once<()=>void>>):void; }`;
        const fresh = { executor: "fresh", accepts: "native", calls: ["later", "foreign"], keeps: true };
        const receiver = { executor: "receiver", accepts: "passes", calls: ["during"], keeps: false };
        const named = [
            { name: "wait", id: "wait", facts: { ...whole, executor: "caller" } },
            { name: "submit", id: "submit", facts: { ...whole, inputs: [fresh] } },
            { name: "Runner", id: "runner", facts: { category: "owner", release: "platform" } },
            {
                name: "Runner.enter",
                id: "enter",
                facts: { ...whole, fails: true, reenters: true, receiver: { escapes: "no" }, inputs: [receiver] },
            },
        ];
        const prefix = 'import { Runner, submit, wait } from "./native.ts"; ';
        for (const [name, body] of [
            ["submit", "submit(()=>wait());"],
            ["enter", "r.enter(()=>wait());"],
        ]) {
            const program = compile(prefix + `export function run(r:Runner):void { ${body} }`, {
                native,
                named,
                executor: true,
                launch: name === "submit",
            });
            assert.equal(client().callbackContext(program, name), name === "submit" ? "fresh" : "receiver");
            assert.equal(client().needsExecutor(program), false);
        }
        // The submitted callback runs on a fresh executor. Dropping an unrelated
        // native owner cannot cause that callback to run on the submitter.
        const drop = compile(prefix + "export function run(r:owned<Runner>):void { submit(()=>wait()); }", {
            native,
            named,
            executor: true,
        });
        assert.equal(client().needsExecutor(drop), false);
        for (const invalid of [{ ...fresh, keeps: false }, { ...fresh, calls: ["later"] }, receiver]) {
            const changed = named.map(x =>
                x.name === "submit" ? { ...x, facts: { ...whole, fails: true, inputs: [invalid] } } : x,
            );
            compile(prefix + "export function run():void {}", { native, named: changed, refused: ["EXTERNAL02"] });
        }
    });

    test("the caller executor follows reached calls independently of task starts", () => {
        const native = "export declare function wait(): void;";
        const entry =
            'import { wait } from "./native.ts"; function inner():void { wait(); } ' +
            "export function run():void { inner(); }";
        function read(source, facts) {
            return compile(source, { native, executor: true, named: [{ name: "wait", id: "wait", facts }] });
        }
        const caller = { ...whole, executor: "caller" };
        const required = read(entry, caller);
        assert.equal(client().needsExecutor(required), true);
        assert.equal(client().startsTask(required), false);
        assert.equal(client().needsExecutor(read(entry, whole)), false);
        assert.equal(client().needsExecutor(read(entry.replace("inner();", ""), caller)), false);
        const indirect = entry.replace("inner();", "const f: () => void = inner; f();");
        const forwarded = read(indirect, caller);
        assert.equal(client().needsExecutor(forwarded), true);
        assert.equal(client().needsExecutorValue(forwarded), true);
        assert.equal(client().needsExecutorValue(read(indirect, whole)), false);
        compile(entry, {
            native,
            named: [{ name: "wait", id: "wait", facts: { ...whole, executor: "other" } }],
            refused: ["ATTR03"],
        });
    });

    test("the executor of an interface method is separate from its owned release", () => {
        const native = "export declare function wait(): void;";
        for (const method of [true, false]) {
            const source = `import { wait } from "./native.ts";
                interface Shown { show(): int32; }
                class Ticket implements Shown {
                    constructor() {}
                    show(): int32 { ${method ? "wait();" : ""} return 1; }
                    @drop close(this: mut<Ticket>): void { ${method ? "" : "wait();"} }
                }
                export function make(): Shown { return new Ticket(); }`;
            const named = [{ name: "wait", id: "wait", facts: { ...whole, executor: "caller" } }];
            const program = compile(source, { native, named, executor: true });
            assert.equal(client().interfaceExecutor(program, false), method);
            assert.equal(client().interfaceExecutor(program, true), !method);
        }
    });
}

export function jobTests(compile, client, whole) {
    nativeStorageTests(compile, client, whole);
    callbackExecutorTests(compile, client, whole);

    test("selected end work counts a source hook and excludes ordinary storage", () => {
        for (const hook of ["", "@drop close(this: mut<Ticket>): void {}"]) {
            const entry = `class Ticket { constructor() {} ${hook} }
                export function make():Ticket { return new Ticket(); }`;
            assert.equal(client().selectedResultEnd(compile(entry, { native: "", named: [] })), hook !== "");
        }
    });

    const scopedGroup = `attr(native({category:"owner", release:"platform"}), {
            spawn:[native({thread:"any", requires:"nothing", receiver:{escapes:"no"}}),{job:native({region:"receiver"})}]
        });
        export declare class Group {spawn(job:owned<()=>void>):void;}
        attr(native({thread:"any", requires:"nothing"}), {body:native({region:"fresh"})});
        export declare function scope(body:(s:Group)=>void):void;`;
    test("a scoped job gets its worker at the submission that needs it", () => {
        const native = scopedGroup + "\nexport declare function need(): void;";
        const named = [{ name: "need", id: "need", facts: { ...whole, executor: "caller" } }];
        const check = (body, expected, worker = true) => {
            const entry = `import {scope,need} from "./native.ts";
                function helper():void { need(); }
                export function run():void { scope(group => { ${body} }); }`;
            const assembly = compile(entry, { native, named, executor: true, worker, assembly: true });
            assert.equal(client().scopedWorkers(assembly).replace("WP", "PW"), expected, body);
        };
        const direct = "group.spawn(():void=>{ need(); });";
        const plain = "group.spawn(():void=>{});";
        check(direct, "W");
        check("group.spawn(():void=>{ helper(); });", "W");
        check("group.spawn(():void=>{ scope(inner=>{inner.spawn(():void=>{need();});}); });", "PW");
        check(plain, "P", false);
        check(plain + direct, "PW");
        check(direct, "Missing driver worker", false);
    });
    test("a scoped transfer proves both stored alternatives and rejects each unknown supplier", () => {
        function submit(body, refused = []) {
            const entry = `import {scope} from "./native.ts";
                class Local implements ThreadBound {
                    value: int32;
                    constructor() { this.value = 1; }
                }
                function read(local: Local): int32 { return local.value; }
                function opaque(): () => void { return () => {}; }
                function replace(f: mut<() => void>): void { f = () => {}; }
                export function start(flag: boolean, n: int32): void {
                    const pinned = new Local();
                    scope(group => {
                        ${body}
                        group.spawn(move(job));
                    });
                }`;
            compile(entry, { native: scopedGroup, named: [], refused });
        }
        const first = "(): void => { const a = n; }";
        const other = "(): void => { const b = n + 1; }";
        const invalid = "(): void => { const c = read(pinned); }";
        const choose = (a, b) => `const job: () => void = flag ? ${a} : ${b};`;
        submit(choose(first, other));
        submit(choose(first, "(): void => { const c = pinned.value; }"));
        submit(choose(invalid, other), ["SEND01"]);
        submit(choose(first, invalid), ["SEND01"]);
        submit(choose(first, "opaque()"), ["SEND01"]);
        submit(`let job: () => void = flag ? ${first} : ${other}; replace(job);`, ["SEND01"]);
    });

    test("a scoped worker accepts a Send result before widening but refuses an unqualified return", () => {
        function submit(result) {
            return `import {scope} from "./native.ts";
                type Job = (() => void) & Send;
                function make(n: int32): Job { return move((): void => { const copy = n; }); }
                function forward(job: owned<Job>): ${result} { return move(job); }
                export function start(): void {
                    scope(s => { s.spawn(forward(make(1))); });
                }`;
        }
        compile(submit("Job"), { native: scopedGroup, named: [] });
        compile(submit("() => void"), { native: scopedGroup, named: [], refused: ["SEND01"] });
    });

    test("a forwarded bounded job has its own convention and every reached supplier", () => {
        const native = scopedGroup;
        const helper = `import {Group,scope} from "./native.ts";
            function named():void {}
            function run(s:Group,job:owned<()=>void>, other:owned<()=>void>):void {
                other();
                s.spawn(move(job));
            }
            export function start():void {scope(s=>{run(s,() => {},named); run(s,named,named);});}`;
        compile(helper, { native, named: [], refused: ["ORIGIN02"] });
        const entry = `import {scope} from "./native.ts";
            function named():void {}
            function run(n:int32,job:()=>void, other:()=>void):void {
                other();
                job();
            }
            export function start():void {
                scope(s=>{
                    const job:()=>void=()=>{};
                    run(1,job,named);
                    run(2,named,named);
                    s.spawn(move(job));
                });
            }`;
        assert.equal(client().forwarded(compile(entry, { native, named: [] })), 11);
    });
}
