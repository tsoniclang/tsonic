import { inlineDeclarations } from "../build.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

// Enter on a new executor even when only the job's cleanup needs it.
const launch = `import { attr, native } from "lang:attributes";
import { once, move, owned, mut } from "lang:ownership";
attr(native({ category: "owner", release: "platform" }), {
    constructor: native({ fails: false, reenters: false, thread: "any", requires: "nothing" }),
    enter: [
        native({ fails: true, reenters: true, thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { job: native({ executor: "receiver", accepts: "passes", calls: ["during"], keeps: false }) }
    ],
    close: native({ fails: true, reenters: true, thread: "any", requires: "nothing", receiver: { escapes: "no" } })
});
export declare class Executor {
    constructor();
    enter(this: Executor, job: owned<once<() => void>>): void;
    close(this: mut<Executor>): void;
}
export function work(job: owned<once<() => void>>): void {
    let executor = new Executor();
    try { executor.enter(move(job)); } finally { executor.close(); }
}
export function drive(job: owned<once<() => void>>): void {
    let executor = new Executor();
    try { executor.enter(move(job)); } finally { executor.close(); }
}
export function drive(job: owned<once<() => Task<void>>>): void {
    drive(move((): void => { job(); }));
}`;

export function addLaunch(api, project, worker = true) {
    api.addModule(project, "driver", "executor.ts", Buffer.from(launch));
    api.addDriver(project, "launch", "driver", "executor.ts", "drive");
    if (worker) {
        api.addDriver(project, "worker", "driver", "executor.ts", "work");
    }
}

function submissionTests(compile, client, whole, job) {
    test("fresh job declarations in either source order need no wrapper without launch", () => {
        const api = client();
        for (const names of [
            ["z", "a"],
            ["a", "z"],
        ]) {
            const project = api.createProject(false);
            api.limitSource(project, 15, 1000000, 100000, 100);
            api.limitAnalysis(project, 128, 100000000, 1000);
            api.limitEvaluation(project, 10000, 128, 100000);
            api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
            api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
            const entry =
                'import { a } from "./a.ts"; import { z } from "./z.ts"; export function run(): void { a(() => {}); z(() => {}); }';
            api.addModule(project, "app", "entry.ts", Buffer.from(entry));
            const source = name => `export declare function ${name}(job:owned<once<()=>void> & Send>):void;`;
            for (const name of names) {
                const text = inlineDeclarations(source(name), [{ name, facts: { ...whole, inputs: [job] } }]);
                api.addModule(project, "app", name + ".ts", Buffer.from(text));
            }
            api.addRoot(project, "app", "entry.ts");
            const checked = api.checkSource(project);
            assert.ok(checked.assembly?.program, JSON.stringify(checked.issue ?? checked.diagnostics));
            assert.equal(api.jobs(checked.assembly?.program, false), "DD");
        }
    });

    test("a program without a fresh callback selects no driver wrapper with or without launch", () => {
        for (const launch of [false, true]) {
            const program = compile("export function run(): void {}", { native: "", named: [], launch });
            assert.equal(client().jobs(program, false), "");
        }
    });

    test("each retained input has its own invocation and capture-end proof across moves", () => {
        const native = `export declare function submit(a: owned<once<() => void>>, b: owned<once<() => void>>): void;
            export declare function wait(): void;`;
        const action = { accepts: "native", calls: ["later"], keeps: true };
        const named = [
            { name: "submit", id: "submit", facts: { ...whole, inputs: [action, action] } },
            { name: "wait", id: "wait", facts: { ...whole, executor: "caller" } },
        ];
        const source = `import { submit, wait } from "./native.ts";
            class Ticket { constructor() {} @drop close(this: mut<Ticket>): void { wait(); } }
            function see(ticket: Ticket): void {}
            export function run(): void {
                const first: once<() => void> = move((): void => {});
                submit(move(first), (): void => { wait(); });
                const ticket = new Ticket();
                submit(move((): void => { see(ticket); }), (): void => {});
            }`;
        const program = compile(source, { native, named, executor: true });
        assert.equal(client().needsExecutorValue(program), true);
        assert.equal(client().suppliedActions(program), "--C-CE--");
    });
}

function forwardingTests(compile, client, whole, job, check) {
    const pass = `type Job = once<() => void> & Send;
        function pass(job: owned<Job>): Job { return move(job); }`;

    test("a forwarded job returns only to the call that supplied it, also through recursion", () => {
        check("submit(pass(() => {})); submit(pass(() => wait()));", "PF", { declarations: pass });
        check("submit(pass(pass(() => wait()))); submit(pass(pass(() => {})));", "FP", { declarations: pass });
        const declarations =
            pass +
            `
            function again(job: owned<Job>, more: boolean): Job {
                if (more) { return again(move(job), false); }
                return pass(move(job));
            }`;
        check("submit(again(() => {}, flag)); submit(again(() => wait(), flag));", "PF", { declarations });
    });

    test("a call that receives an outside job cannot spoil a different returned job", () => {
        const native = "export declare function submit(job:owned<once<()=>void> & Send>):void;";
        const named = [{ name: "submit", id: "submit", facts: { ...whole, inputs: [job] } }];
        for (const [value, expected] of [
            ["known", "P"],
            ["unknown", "Unresolved fresh job supplier"],
        ]) {
            const source = `import { submit } from "./native.ts";
                ${pass}
                export function run(other: owned<Job>): void {
                    const known = pass(() => {});
                    const unknown = pass(move(other));
                    submit(move(${value}));
                }`;
            const program = compile(source, { native, named, executor: true });
            assert.equal(client().jobs(program, false), expected);
        }
    });

    test("a read sees only the installations reaching it across branches and loops", () => {
        const first = "let x: Job = move((): void => { wait(); });";
        const quiet = "x = move((): void => {});";
        const send = "submit(move(x));";
        for (const [change, expected] of [
            [quiet, "P"],
            [`if (flag) { ${quiet} }`, "F"],
            [`if (flag) { ${quiet} } else { ${quiet} }`, "P"],
            [`while (flag) { ${quiet} break; }`, "F"],
            [`if (flag) { return; } ${quiet}`, "P"],
            [`x = pass(move(x));`, "F"],
            [`${quiet} x = pass(move(x));`, "P"],
        ]) {
            check(`${first} ${change} ${send}`, expected, { declarations: pass });
        }
    });

    test("native action proofs use the matched arguments and exclude a retired closure", () => {
        const native = `export declare function submit(a: owned<once<() => void>>, b: owned<once<() => void>>): void;
            export declare function wait(): void;`;
        const action = { accepts: "native", calls: ["later"], keeps: true };
        const named = [
            { name: "submit", id: "submit", facts: { ...whole, inputs: [action, action] } },
            { name: "wait", id: "wait", facts: { ...whole, executor: "caller" } },
        ];
        const source = `import { submit, wait } from "./native.ts";
            type Job = once<() => void>;
            function pass(job: owned<Job>): Job { return move(job); }
            export function run(other: owned<Job>): void {
                submit(pass(() => {}), pass(() => wait()));
                submit(pass(() => {}), pass(move(other)));
                let x: Job = move((): void => { wait(); });
                x = move((): void => {});
                submit(move(x), (): void => {});
            }`;
        const program = compile(source, { native, named, executor: true });
        assert.equal(client().suppliedActions(program), "--C-" + "--?" + "----");
    });
}

function projectedJobTests(check) {
    const work = `type Job = once<() => void> & Send;
        type Work = { run: Job; finish: Job };
        function make(): Work {
            return { run: move((): void => {}), finish: move((): void => { wait(); }) };
        }
        function forward(value: owned<Work>): Work { return move(value); }`;

    test("the same projected return at two call sites keeps distinct sources", () => {
        const declarations =
            work +
            `
            function quiet(): Work {
                return { run: move((): void => {}), finish: move((): void => {}) };
            }`;
        check(
            `const { run, finish } = forward(quiet());
            const { run: next, finish: last } = forward(make());
            submit(move(finish)); submit(move(last));`,
            "PF",
            { declarations },
        );
    });

    test("a field replacement keeps the other field and ends the old supply", () => {
        check(
            `let pair = make();
            pair.run = move((): void => { wait(); });
            pair.finish = move((): void => {});
            const { run, finish } = move(pair);
            submit(move(run)); submit(move(finish));`,
            "FP",
            { declarations: work },
        );
    });

    test("an extracted job keeps its own suppliers through record construction, return and move", () => {
        check(
            `const pair = forward(make());
            const { run, finish } = move(pair);
            submit(move(run)); submit(move(finish));`,
            "PF",
            { declarations: work },
        );
    });

    test("nested projections preserve layout positions even with a reversed pattern", () => {
        const declarations =
            work +
            `
            type Box = { value: Work };
            function wrap(value: owned<Work>): Box { return { value: move(value) }; }`;
        check(
            `const { value } = wrap(make());
            const { finish, run } = move(value);
            submit(move(finish)); submit(move(run));`,
            "FP",
            { declarations },
        );
    });

    test("a fresh supplier in one alternative affects only the corresponding field", () => {
        const declarations =
            work +
            `
            function quiet(): Work {
                return { run: move((): void => {}), finish: move((): void => {}) };
            }`;
        check(
            `const { run, finish } = flag ? make() : quiet();
            submit(move(run)); submit(move(finish));`,
            "PF",
            { declarations },
        );
    });
}

export function freshJobTests(compile, client, whole) {
    const job = { executor: "fresh", accepts: "native", calls: ["later", "foreign"], keeps: true };
    submissionTests(compile, client, whole, job);

    function check(
        body,
        expected,
        { declarations = "", launch = true, wait = true, later = false, worker = true } = {},
    ) {
        const tail = later ? ", n: int32" : "";
        const native = `export declare function submit(job:owned<once<()=>void> & Send>${tail}):void;
            export declare function wait():void;
            export declare function number():int32;`;
        const named = [
            { name: "submit", id: "submit", facts: { ...whole, inputs: later ? [job, {}] : [job] } },
            { name: "wait", id: "wait", facts: wait ? { ...whole, executor: "caller" } : whole },
            { name: "number", id: "number", facts: { ...whole, fails: true } },
        ];
        const source = `import { wait, submit, number } from "./native.ts";
            ${declarations}
            export function run(flag: boolean): void { ${body} }`;
        const program = compile(source, { native, named, launch, executor: wait, worker });
        assert.equal(client().jobs(program, later), expected);
    }

    test("fresh boundaries select each job separately and keep only used adapters", () => {
        check("submit(() => {});", "D", { wait: false, launch: false });
        check("submit(() => {});", "P");
        check("submit(() => {}); submit(() => wait());", "PF");
        check("submit(flag ? () => {} : () => wait());", "F");
    });

    test("a missing worker is reported only for a selected job that needs its own executor", () => {
        check("submit(() => {});", "P", { worker: false });
        check("submit(() => wait());", "Missing driver worker", { worker: false });
    });

    test("a generic constructor preserves the worker launch through specialization", () => {
        const native = `export declare function submit(job:owned<once<()=>void> & Send>):void;
            export declare function wait():void;`;
        const named = [
            { name: "submit", id: "submit", facts: { ...whole, inputs: [job] } },
            { name: "wait", id: "wait", facts: { ...whole, executor: "caller" } },
        ];
        for (const [body, expected] of [
            ["wait();", "F"],
            ["", "P"],
        ]) {
            const source = `import { wait, submit } from "./native.ts";
                class Start<T> {
                    constructor(job: owned<once<() => void> & Send>) { submit(move(job)); }
                }
                export function run(): void { new Start<int32>(() => { ${body} }); }`;
            const program = compile(source, { native, named, executor: true, launch: true });
            assert.equal(client().specializedJob(program), expected);
        }
    });

    forwardingTests(compile, client, whole, job, check);
    projectedJobTests(check);
    test("outside record fields do not acquire a closed supplier from their type", () => {
        const native = "export declare function submit(job:owned<once<()=>void> & Send>):void;";
        const named = [{ name: "submit", id: "submit", facts: { ...whole, inputs: [job] } }];
        const source = `import { submit } from "./native.ts";
            type Work = { run: once<() => void> & Send };
            export function run(work: owned<Work>): void {
                const { run } = move(work);
                submit(move(run));
            }`;
        const program = compile(source, { native, named, launch: true, executor: true });
        assert.equal(client().jobs(program, false), "Unresolved fresh job supplier");
        assert.equal(client().jobIssueStart(program), source.indexOf("move(run)"));
    });

    test("job demand follows cleanup and the next argument can fail after transfer", () => {
        const declarations = `class Ticket {
            constructor() {}
            @drop close(this:mut<Ticket>):void { wait(); }
        }`;
        check("submit(() => { const ticket = new Ticket(); });", "F", { declarations });
        check("submit(() => wait(), number());", "F", { later: true });
        check("submit(() => wait(), number());", "D", { wait: false, launch: false, later: true });
    });
}

export function workerTests(compile, whole) {
    const native = "export declare function tied(): void;";
    const named = [{ id: "tied", name: "tied", facts: { ...whole, thread: "program", reenters: false } }];
    const prelude = `import { tied } from "./native.ts";
        type Job = once<() => void> & Send;
        function run(job: owned<once<() => void>>): void { job(); }
        function release(job: owned<once<() => void>>): void {}
        function local(): void { tied(); }
        interface Work { perform(): void; }
        class Bound implements Work { perform(): void { tied(); } }
        class Free implements Work { perform(): void {} }
        function call(work: owned<Work>): void { work.perform(); }
        function drop(work: owned<Work>): void {}
    `;
    function check(body, refused = [], inputs = "") {
        const entry = prelude + `export function make(${inputs}): Job { return move((): void => { ${body} }); }`;
        compile(entry, { native, named, refused });
    }

    test("invoking or releasing an input needs only the proof at transfer", () => {
        check("run(move(job));", [], "job: owned<Job>");
        check("release(move(job));", [], "job: owned<Job>");
        check("call(move(work));", [], "work: owned<Work & Send>");
        check("drop(move(work));", [], "work: owned<Work & Send>");
        check("call(new Free());");
        check("run(move(job));", ["SEND01"], "job: owned<once<() => void>>");
    });

    test("making a tied value counts even when the receiver only releases it", () => {
        for (const body of [
            "run(() => { tied(); });",
            "release(() => { tied(); });",
            "const named = local;",
            "const external = tied;",
            "call(new Bound());",
            "drop(new Bound());",
        ]) {
            check(body, ["SEND01"]);
        }
    });

    test("only the stored receiver argument is returned without a new host callback", () => {
        const native = `export declare class Cell<T> implements Copy {
            constructor(value: owned<T>);
            value(): borrow<T, this>;
            take(): origins<T, never>;
            other(): origins<() => void, never>;
        }`;
        const method = {
            ...whole,
            requires: { text: "Keep the stored value live." },
            reenters: false,
            callsThroughResult: "none",
            inputs: [],
        };
        const named = [
            { name: "Cell", id: "cell", facts: { category: "handle", types: [{ takes: "any", storage: "stored" }] } },
            {
                name: "Cell.constructor",
                id: "create",
                facts: { ...whole, reenters: false, inputs: [{ keeps: true, calls: [] }] },
            },
            { name: "Cell.value", id: "read", facts: { ...method, receiver: { escapes: "result" } } },
            { name: "Cell.take", id: "take", facts: { ...method, receiver: { escapes: "no" } } },
            { name: "Cell.other", id: "other", facts: { ...method, receiver: { escapes: "no" } } },
        ];
        function use(member, refused) {
            const entry = `import { Cell } from "./native.ts";
                export function make(): once<() => void> & Send {
                    return move((): void => {
                        const cell = new Cell<() => void>(() => {});
                        unsafe(() => cell.${member}())();
                    });
                }`;
            compile(entry, { native, named, refused });
        }
        use("value", []);
        use("take", []);
        use("other", ["SEND01"]);
    });

    test("a library can supply a tied value through a result, an input or a nested callback", () => {
        function outside(declaration, body, inputs, refused) {
            const source = `export declare function give${declaration};`;
            const entry = `import { give } from "./native.ts";
                function apply(f: owned<() => void>): void { f(); }
                export function make(): once<() => void> & Send {
                    return move((): void => { ${body} });
                }`;
            const facts = { ...whole, inputs };
            compile(entry, { native: source, named: [{ id: "give", name: "give", facts }], refused });
        }
        const during = [{ calls: ["during"], accepts: "native", keeps: false }];
        outside("(k: owned<(f: owned<() => void>) => void>): void", "give(apply);", during, ["SEND01"]);
        outside("(): () => void", "const f = give();", [], ["SEND01"]);
        outside("(): (() => void) & Send", "const f = give();", [], []);
        outside("(): (() => void)[]", "const list = give();", [], ["SEND01"]);
        outside(
            "(x: mut<() => void>): void",
            "let x: () => void = () => {}; give(x);",
            [{ escapes: "no", writes: ["replace", "none"], calls: ["during"], accepts: "native" }],
            ["SEND01"],
        );
        outside("(k: owned<() => (f: owned<() => void>) => void>): void", "give(() => apply);", during, ["SEND01"]);
    });
}
