import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { command, run } from "../support/project.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const manifest = () => JSON.parse(readFileSync(join(root, "package.json")));
function project(source, replace) {
    const cwd = mkdtempSync(join(tmpdir(), "js-provider-"));
    const packages = join(cwd, "node_modules/@tsonic");
    mkdirSync(packages, { recursive: true });
    const wrapper = join(packages, "javascript");
    if (!replace) {
        symlinkSync(root, wrapper, "dir");
    } else {
        const metadata = manifest();
        replace(metadata);
        mkdirSync(wrapper);
        writeFileSync(join(wrapper, "package.json"), JSON.stringify(metadata));
    }
    symlinkSync(realpathSync(join(root, "node_modules/@tsonic/common")), join(packages, "common"), "dir");
    const dependencies = { "@tsonic/common": manifest().dependencies["@tsonic/common"] };
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ type: "module", dependencies }));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["js"] }));
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "src/main.ts"), source);
    return cwd;
}

const pure = "export function main(): void {}";
test("an unused failure provider contributes no factory to the output", () => {
    const cwd = project(pure);
    run(cwd, [command, "build"]);
    const out = join(cwd, "out/js");
    for (const file of readdirSync(out).filter(file => file.endsWith(".mjs"))) {
        assert.doesNotMatch(readFileSync(join(out, file), "utf8"), /installFailure|makeReport/);
    }
});

test("the wrapper needs the installed version and the checked factory", () => {
    for (const replace of [
        metadata => {
            metadata.dependencies["@tsonic/common"] = "0.0.0";
        },
        metadata => {
            metadata.tsonic.runtime.failure.factory = "missing";
        },
    ]) {
        const cwd = project(pure, replace);
        assert.match(run(cwd, [command, "build"], { status: 1 }).stderr, /FILE05/);
    }
});

test("a Node failure keeps its checked kind and code through a second read and rethrow", () => {
    const cwd = project(`import { fail } from "./native";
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
}`);
    writeFileSync(
        join(cwd, "src/native.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({ fails: true, thread: "program", reenters: false, requires: "nothing" }));
export declare function fail(): void;`,
    );
    writeFileSync(
        join(cwd, "src/native.mjs"),
        `import { readFileSync } from "node:fs";
export function fail() { readFileSync(new URL("missing", import.meta.url)); }`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

test("claim alone selects a report for each index failure", () => {
    const cwd = project(`import { claim } from "common:host-failure";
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
}`);
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

test("a reached foreign symbol has no JavaScript ABI", () => {
    const cwd = project(`import { value } from "./native";
export function main(): void { unsafe(() => value()); }`);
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

test("native conversion captures code before text, uses the selected tags and preserves the first place", async () => {
    const { errorFrom } = await import("../../dist/runtime/library.mjs");
    const { installFailure, failureDetail, claimFailure } = await import("../../dist/runtime/fault.mjs");
    installFailure((text, place, detail) => ({ text, place, offered: false, detail }), { NotFound: 42, Other: 3 });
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
    assert.equal(failure.report.place, "main.ts:2:5");
    const report = failure.report;
    const owner = { failure };
    assert.equal(claimFailure(owner, "failure"), true);
    assert.equal(claimFailure([await Promise.resolve(errorFrom(failure))], 0), false);
    assert.equal(failure.report, report);
    assert.equal(report.offered, true);
    assert.equal(report.place, "main.ts:2:5");
    const first = failureDetail(failure);
    assert.equal(first.kind.tag, 42);
    first.kind.tag = 3;
    assert.deepEqual(failureDetail(failure), { kind: { tag: 42, value: {} }, nativeCode: "ENOENT" });
    const denied = new Proxy(
        {},
        {
            get() {
                throw new Error("unavailable");
            },
        },
    );
    assert.equal(failureDetail(errorFrom(denied)), null);
});

const { suspension } = await import(
    new URL("../../../cli/command/test/suspension.mjs", import.meta.resolve("@tsonic/host/build"))
);
for (const { name, source, code, trace } of suspension) {
    test(name, () => {
        const cwd = project(source);
        symlinkSync(
            realpathSync(join(root, "node_modules/@tsonic/node-js")),
            join(cwd, "node_modules/@tsonic/node-js"),
            "dir",
        );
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

const operations = [
    ["thread.spawn", "const thread = spawn<int32>(() => 42); move(thread).join();"],
    ["task.spawn", "const answer = pooled<int32>(() => 42);"],
    [
        "thread.join",
        "let list: Thread<int32>[] = []; const thread = list.pop(); if (thread !== null) move(thread).join();",
    ],
];
const threads = 'import { Thread, spawn, pooled } from "common:threads";\n';

for (const [runtime, body] of operations) {
    test("selection refuses " + runtime + " at its reached use", () => {
        const cwd = project(threads + "export function main(): void { " + body + " }");
        const { stderr } = run(cwd, [command, "build"], { status: 1 });
        assert.match(stderr, /^src\/main\.ts:2:\d+ JS_PROVIDER /);
        assert.ok(stderr.includes("No JavaScript runtime operation for " + runtime), stderr);
    });
}

test("unreached thread operations do not demand a JavaScript provider", () => {
    const cwd = project(
        threads +
            `
        function unused(): Task<int32> {
            const thread = spawn<int32>(() => 42);
            const result = move(thread).join();
            return pooled<int32>(() => result);
        }
        export function main(): void {}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

const bounded =
    'import { scope, condition, Condition } from "common:threads";\nimport { Mutex } from "lang:threads";\n';
const existing = "let items: Condition<int32>[] = []; const c = items.pop(); if (c === null) return; ";

for (const [name, body] of [
    ["scoped launch", "scope(group => { group.spawn(() => {}); });"],
    ["scope", "scope(group => {});"],
    ["condition", "const m = new Mutex<int32>(0); const c = condition(m);"],
    ["guarded wait", existing + "const m = new Mutex<int32>(0); using g = m.lock(); c.wait(g);"],
    ["signal", existing + "c.signal();"],
    ["signalAll", existing + "c.signalAll();"],
]) {
    test("a reached " + name + " requires a provider at the demand site", () => {
        const cwd = project(bounded + "export function main(): void { " + body + " }");
        const { stderr } = run(cwd, [command, "build"], { status: 1 });
        assert.match(stderr, /^src\/main\.ts:3:\d+ JS_PROVIDER .*has no JavaScript provider/);
    });
}

test("unreached scope, wait and signal operations need no JavaScript provider", () => {
    const cwd = project(
        bounded +
            `
function unused(): void {
    scope(group => { group.spawn(() => {}); });
    const mutex = new Mutex<int32>(0);
    const changed = condition(mutex);
    using guard = mutex.lock();
    changed.signal();
    changed.signalAll();
    changed.wait(guard);
}
export function main(): void {}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});

const orders = ["Acquire", "Release", "AcqRel", "SeqCst"];
for (const order of orders) {
    test("a reached " + order + " fence requires a JavaScript provider", () => {
        const cwd = project(`import { fence, ${order} } from "common:threads";
export function main(): void { fence(${order}); }`);
        const { stderr } = run(cwd, [command, "build"], { status: 1 });
        assert.match(stderr, /JS_PROVIDER .*Fence has no JavaScript provider/);
    });
}

test("importing memory orders and leaving a fence unused needs no provider", () => {
    const cwd = project(`import { fence, Relaxed, Acquire, Release, AcqRel, SeqCst } from "common:threads";
function unused(): void { fence(Release); }
export function main(): void {
    if (Relaxed !== 0 || Acquire !== 1 || Release !== 2 || AcqRel !== 3 || SeqCst !== 4) throw new Error("Bad order");
}`);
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
    test("a demand for unbound " + name + " names the missing JavaScript provider", () => {
        const cwd = project(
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

test("unselected volatile operations need no provider", () => {
    const cwd = project(
        unbound +
            `function unused(word: Word): void { writeVolatile(word, readVolatile(word)); }
export function main(): void {}`,
    );
    run(cwd, [command, "build"]);
    run(cwd, ["out/js/start.mjs"]);
});
