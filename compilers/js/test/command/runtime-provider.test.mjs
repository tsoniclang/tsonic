import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { command, compile, exercise, installCommand, run } from "../support/project.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const manifest = () => JSON.parse(readFileSync(join(root, "package.json")));
function project(context, source, replace) {
    const cwd = mkdtempSync(join(tmpdir(), "js-provider-"));
    context.after(() => rmSync(cwd, { recursive: true, force: true }));
    installCommand(cwd, replace);
    const dependencies = { "@tsonic/common": manifest().dependencies["@tsonic/common"] };
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ type: "module", dependencies }));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["js"] }));
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "src/main.ts"), source);
    return cwd;
}

const pure = "export function main(): void {}";
test("an unused driver contributes no host failure call to the output", context => {
    const cwd = project(context, pure);
    run(cwd, [command, "build"]);
    const out = join(cwd, "out/js");
    for (const file of readdirSync(out).filter(file => file.endsWith(".mjs"))) {
        assert.doesNotMatch(readFileSync(join(out, file), "utf8"), /raiseFailure|claimFailure/);
    }
});

test("a synchronous main drains nested microtasks after the callbacks already queued", context => {
    const cwd = project(
        context,
        `import { microtask } from "common:tasks";
import { mark } from "./native";
export function main(): void {
    microtask((): void => {
        mark(1);
        microtask((): void => { mark(3); });
    });
    microtask((): void => { mark(2); });
    mark(0);
}`,
    );
    writeFileSync(
        join(cwd, "src/native.ts"),
        `import { attr, native } from "lang:attributes";
import { mark as record } from "./provider.js";
attr(native({ binds: record, fails: true, thread: "program", reenters: false, requires: "nothing" }));
export declare function mark(value: int32): void;`,
    );
    writeFileSync(join(cwd, "src/provider.js"), "export function mark(value) { console.log(value); }");
    run(cwd, [command, "build"]);
    assert.equal(run(cwd, ["out/js/start.mjs"]).stdout, "0\n1\n2\n3\n");
});

test("the wrapper must declare its own common dependency for private imports", context => {
    const cwd = project(context, pure, metadata => {
        metadata.dependencies = {};
    });
    assert.match(run(cwd, [command, "build"], { status: 1 }).stderr, /FILE05/);
});

test("a Node failure keeps its checked kind and code through a second read and rethrow", context => {
    const cwd = project(
        context,
        `import { fail } from "./native";
import { hostFailure as inspect, claim } from "common:host-failure";
import { NotFound } from "common:failure";
export function main(): void {
    try {
        try { fail(); }
        catch (error) {
            let caught = move(error);
            if (!claim(caught)) throw new Error("already offered");
            const first = inspect(caught);
            if (first === null || !is<NotFound>(first.kind)) throw new Error("missing kind");
            throw move(caught);
        }
    } catch (error) {
        let again = move(error);
        if (claim(again)) throw new Error("lost offer");
        const second = inspect(again);
        if (second === null) throw new Error("missing detail");
        const code = second.nativeCode;
        if (!is<string>(code) || code !== "ENOENT") throw new Error("wrong code");
        return;
    }
    throw new Error("missing failure");
}`,
    );
    writeFileSync(
        join(cwd, "src/native.ts"),
        `import { attr, native } from "lang:attributes";
import { fail as failNative } from "./provider.js";
attr(native({ binds: failNative, fails: true, thread: "program", reenters: false, requires: "nothing" }));
export declare function fail(): void;`,
    );
    writeFileSync(
        join(cwd, "src/provider.js"),
        `import { readFileSync } from "node:fs";
export function fail() { readFileSync(new URL("missing", import.meta.url)); }`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

test("each index failure has its own claim", context => {
    const cwd = project(
        context,
        `import { claim } from "common:host-failure";
function at(index: uint32): int32 {
    const values: int32[] = [42];
    return values[index];
}
export function main(): void {
    for (let i: uint32 = 1; i < 3; i += 1) {
        try { at(i); }
        catch (error) {
            let caught = move(error);
            if (!claim(caught) || claim(caught)) throw move(caught);
        }
    }
}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

test("a reached foreign symbol has no JavaScript ABI", context => {
    const cwd = project(
        context,
        `import { value } from "./native";
import { unsafe } from "lang:unsafe";
export function main(): void { unsafe(() => value()); }`,
    );
    writeFileSync(
        join(cwd, "src/native.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ foreign: { archive: "math", symbol: "value" }, fails: false, thread: "any",
    reenters: false, requires: { text: "Run with the process ready." } }));
export declare function value(): void;`,
    );
    const settings = { main: "src/main.ts", targets: ["js"], archives: { math: { linux: "lib/libmath.a" } } };
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify(settings));
    assert.match(run(cwd, [command, "build"], { status: 1 }).stderr, /JS_PROVIDER.*foreign archive/s);
});

test("native conversion captures code before text and preserves the first place and claim", async () => {
    const { errorFrom } = await import("../../dist/runtime/library.mjs");
    const { claimFailure } = await import("../../dist/runtime/fault.mjs");
    const native = new Error();
    let code = "ENOENT";
    Object.defineProperties(native, {
        code: {
            get() {
                return code;
            },
        },
        message: {
            get() {
                code = "OTHER";
                return "missing\ud800";
            },
        },
    });
    const failure = errorFrom(native, "main.ts:2:5");
    assert.equal(failure.message, "missing\ufffd");
    assert.equal(errorFrom(failure, "other.ts:7:1"), failure);
    assert.equal(failure.place, "main.ts:2:5");
    assert.equal(failure.code, "ENOENT");
    assert.equal(failure.cause, native);
    assert.equal(claimFailure({ failure }, "failure"), true);
    assert.equal(claimFailure([await Promise.resolve(errorFrom(failure))], 0), false);
    assert.equal(failure.offered, true);
    assert.equal(failure.code, "ENOENT");
    const denied = new Proxy(
        {},
        {
            get() {
                throw new Error("unavailable");
            },
        },
    );
    assert.equal(errorFrom(denied).code, null);
});

const { suspension } = await import(
    new URL("../../../cli/command/test/suspension.mjs", import.meta.resolve("@tsonic/host/build"))
);
for (const { name, source, code, trace } of suspension) {
    test(name, context => {
        const cwd = project(context, source);
        const dependencies = manifest().dependencies;
        writeFileSync(
            join(cwd, "package.json"),
            JSON.stringify({
                type: "module",
                dependencies: {
                    "@tsonic/common": dependencies["@tsonic/common"],
                    "@tsonic/node-js": dependencies["@tsonic/node-js"],
                },
            }),
        );
        run(cwd, [command, "build"]);
        run(cwd, ["out/js/start.mjs"], { status: code });
        assert.equal(readFileSync(join(cwd, "trace"), "utf8"), trace);
    });
}

const threads = 'import { Thread, scope, spawn, pooled } from "common:threads";\n';

for (const [name, provider, body] of [
    ["thread launch and join", "join", "const thread = spawn<int32>(() => 42); move(thread).join();"],
    ["pooled job", "submit", "const answer = pooled<int32>(() => 42);"],
    [
        "join alone",
        "join",
        "let list: Thread<int32>[] = []; const thread = list.pop(); if (thread !== null) move(thread).join();",
    ],
    ["scoped launch", "scope", "scope(group => { group.spawn(() => {}); });"],
    ["scope", "scope", "scope(group => {});"],
]) {
    test("a reached " + name + " requires a JavaScript provider at its use", context => {
        const cwd = project(context, threads + "export function main(): void { " + body + " }");
        const { stderr } = run(cwd, [command, "build"], { status: 1 });
        assert.match(stderr, /^src\/main\.ts:2:\d+ JS_PROVIDER /);
        assert.ok(stderr.includes(" JS_PROVIDER " + provider + " has no JavaScript provider"), stderr);
        if (provider === "scope") {
            assert.doesNotMatch(stderr, /related/);
        } else if (provider === "submit") {
            assert.match(stderr, /run a job on another thread/);
            assert.match(stderr, /related node_modules\/@tsonic\/common\/src\/threads\/notice\.js\.ts:\d+:\d+/);
        } else {
            assert.match(stderr, /related node_modules\/@tsonic\/common\/src\/threads\/jobs\.ts:\d+:\d+/);
            assert.doesNotMatch(stderr, /run a job on another thread/);
        }
    });
}

test("a pooled job is located in the requesting app module even when main is in a different file", context => {
    const cwd = project(context, 'import { run } from "./work"; export function main(): void { run(); }');
    writeFileSync(
        join(cwd, "src/work.ts"),
        threads +
            `
export function run(): void {
    const answer = pooled<int32>(() => 42);
}`,
    );
    const { stderr } = run(cwd, [command, "build"], { status: 1 });
    assert.match(
        stderr,
        /^src\/work\.ts:4:\d+ JS_PROVIDER submit has no JavaScript provider to run a job on another thread/,
    );
    assert.match(stderr, /related node_modules\/@tsonic\/common\/src\/threads\/notice\.js\.ts:\d+:\d+/);
});

test("unreached job and scope operations do not demand a JavaScript provider", context => {
    const cwd = project(
        context,
        threads +
            `
        function unused(): Task<int32> {
            scope(group => { group.spawn(() => {}); });
            const thread = spawn<int32>(() => 42);
            const result = move(thread).join();
            return pooled<int32>(() => result);
        }
        export function main(): void {}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

test("a failed reentry or wait leaves the first grant live until its owner exits", context => {
    const cwd = project(
        context,
        `import { Condvar, Mutex } from "common:mutex";
function reenter(lock: Mutex<int32>): void {
    try {
        const second = lock.lock();
        throw new Error("reentry succeeded");
    } catch (error) {
        if (error.message !== "The lock is already held") throw move(error);
    }
}
function check(lock: Mutex<int32>, changed: Condvar, reason: string): void {
    let guard = lock.lock();
    reenter(lock);
    try {
        changed.wait(guard);
        throw new Error("wait succeeded");
    } catch (error) {
        if (error.message !== reason) throw move(error);
    }
    reenter(lock);
    guard.value += 1;
}
export function main(): void {
    const first = new Mutex<int32>(5);
    const other = new Mutex<int32>(9);
    const changed = new Condvar();
    check(first, changed, "Cannot wait on the only JavaScript thread because no other thread can notify it");
    check(other, changed, "The condition belongs to another mutex");
    const after = first.lock();
    if (after.value !== 6) throw new Error("lost value");
}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

test("a blocked channel wait fails without losing the lock or the queued item", context => {
    const cwd = project(
        context,
        `import { channel } from "common:threads";
export function main(): void {
    const jobs = channel<uint32>(1);
    const blocked = "Cannot wait on the only JavaScript thread because no other thread can notify it";
    try {
        jobs.receiver.receive();
        throw new Error("empty receive succeeded");
    } catch (error) {
        if (error.message !== blocked) throw move(error);
    }
    jobs.sender.send(17);
    try {
        jobs.sender.send(23);
        throw new Error("full send succeeded");
    } catch (error) {
        if (error.message !== blocked) throw move(error);
    }
    const item = jobs.receiver.receive();
    if (item === null || item.value !== 17) throw new Error("lost queued item");
}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

test("the platform supplies condition notifications and all four supported fences", context => {
    const cwd = project(
        context,
        `import { Condvar } from "common:mutex";
import { fence, Acquire, Release, AcqRel, SeqCst } from "common:atomic";
export function main(): void {
    const changed = new Condvar();
    changed.notifyOne();
    changed.notifyAll();
    fence(Acquire);
    fence(Release);
    fence(AcqRel);
    fence(SeqCst);
}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

// The pointer package does not target JS. Exercise the unbound declaration
// path with a local opaque word and no operation that accesses host memory.
const unbound = `import { attr, native } from "lang:attributes";
class Word {}
attr(native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    { word: native({ escapes: "no" }) });
declare function readVolatile(word: Word): uint32;
attr(native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    { word: native({ escapes: "no" }), value: native({ escapes: "no" }) });
declare function writeVolatile(word: Word, value: uint32): void;
`;
for (const [name, use] of [
    ["readVolatile", "const v = readVolatile(word);"],
    ["writeVolatile", "writeVolatile(word, 1);"],
]) {
    test("a demand for unbound " + name + " names the missing JavaScript provider", context => {
        const cwd = project(
            context,
            unbound +
                `export function main(): void {
    let words: Word[] = [];
    const word = words.pop();
    if (word === null) return;
    ${use}
}`,
        );
        const { stderr } = run(cwd, [command, "build"], { status: 1 });
        assert.match(stderr, /^src\/main\.ts:13:\d+ JS_PROVIDER /);
        assert.ok(stderr.includes(name + " has no JavaScript provider"), stderr);
    });
}

test("unselected volatile operations need no provider", context => {
    const cwd = project(
        context,
        unbound +
            `function unused(word: Word): void { writeVolatile(word, readVolatile(word)); }
export function main(): void {}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

test("separate libraries keep their own executor across calls, callbacks, idle and failure", () => {
    function library(initial) {
        return compile(
            {
                "main.ts": `
                import { slot, executor } from "common:threads";
                import { Atomic } from "common:atomic";
                import { microtask } from "common:tasks";
                import { callback } from "./native";
                import { drop } from "lang:classes";

                class Counter {
                    readonly count: Atomic<int32>;
                    constructor() { this.count = new Atomic<int32>(${initial}); }
                }
                export function next(): int32 {
                    const state = slot<Counter>(executor, () => new Counter());
                    return state.value.count.fetchAdd(1);
                }
                export function later(): void { microtask((): void => { next(); }); }
                export function nested(): int32 { next(); return callback(); }
                class Ticket {
                    @drop close(this: mut<Ticket>): void {
                        // A lost slot or a failed call leaves the counter short of the required value.
                        try { next(); } catch { return; }
                    }
                }
                export function keep(): Ticket { return new Ticket(); }
                export function end(t: owned<Ticket>): void {}
                type Read = () => int32;
                export function read(): Read { return (): int32 => next(); }
                async function pause(): Task<void> {}
                export async function advance(fail: boolean): Task<int32> {
                    await pause();
                    const n = next();
                    if (fail) { throw new Error("declined"); }
                    return n;
                }
            `,
                "native.ts": `import { attr, native } from "lang:attributes";
                import { invoke } from "./callback.js";
                attr(native({ binds: invoke, thread: "program", requires: "nothing", fails: true, reenters: true }));
                export declare function callback(): int32;`,
                "callback.js": "export function invoke() { return globalThis.readCounter(); }",
            },
            {
                names: ["next", "later", "nested", "keep", "end", "read", "advance"],
                dependencies: { "@tsonic/common": "*" },
            },
        );
    }
    const a = library(0);
    const b = library(50);
    const other = pathToFileURL(join(b.cwd, "out", b.manifest.exports[0].module)).href;
    exercise(
        a,
        `
        import * as second from ${JSON.stringify(other)};
        assert.equal(api.next(), 0);
        assert.equal(second.next(), 50);
        const ticket = api.keep();
        const read = api.read();
        globalThis.readCounter = api.next;
        assert.equal(api.nested(), 2);
        assert.deepEqual(await Promise.all([api.advance(false), second.advance(false), api.advance(false)]), [3, 51, 4]);
        api.later();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(read(), 6);
        api.end(ticket);
        assert.equal(api.next(), 8);
        await assert.rejects(api.advance(true), /declined/);
        api.later();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(api.next(), 11);
        assert.equal(second.next(), 52);
    `,
        { env: { NODE_OPTIONS: "--unhandled-rejections=strict" } },
    );
});
