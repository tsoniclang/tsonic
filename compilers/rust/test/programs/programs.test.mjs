import assert from "node:assert/strict";
import { emit } from "../output/source.mjs";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { application, build, execute } from "../support/build.mjs";
import { shared } from "../support/adapter.mjs";
import { assertFailure, compile, example, runProgram } from "../support/program.mjs";

test("loan in a field, reverse hooks and failure across two calls", () => {
    const folder = example();
    for (const release of [false, true]) {
        const executable = build(folder, release);
        assertFailure(execute(folder, executable, []));
    }
});

test("a generic arm may collapse onto a named arm after a null test", () => {
    const folder = compile(`
class K { n:int32; constructor(n:int32){this.n=n;} }
class Other {}
function f<T>(b: owned<T | K | null>): T | K | null {
    if (b === null) return null;
    return move(b);
}
export function main(): void {
    const a = f<K>(new K(42));
    const b = f<Other>(new K(17));
    const c = f<K>(null);
    if (a === null || a.n !== 42) throw new Error("collapsed");
    if (!is<K>(b) || b.n !== 17) throw new Error("distinct");
    if (c !== null) throw new Error("absence");
}`);
    const result = execute(folder, build(folder, process.env.TSONIC_RUST_CASE_RELEASE === "1"), []);
    assert.equal(result.status, 0, result.stderr);
});

test("empty cleanup still distinguishes break from continue", () => {
    const { project, diagnostic } = emit(
        `
function rounds(stop: boolean): int32 {
    let i: int32 = 0;
    while (i < 3) {
        i += 1;
        if (stop) break;
        else continue;
    }
    return i;
}
export function main(): void {
    if (rounds(true) !== 1 || rounds(false) !== 3) throw new Error("destination");
}`,
        true,
    );
    assert.equal(diagnostic, null);
    function run(input) {
        const folder = application(input);
        return execute(folder, build(folder, process.env.TSONIC_RUST_CASE_RELEASE === "1"), []);
    }
    const good = run(project);
    assert.equal(good.status, 0, good.stderr);
    let changes = 0;
    const files = project.files.map(file => ({
        ...file,
        text: file.text.replace(/\bcontinue;/g, () => {
            changes++;
            return "break;";
        }),
    }));
    assert.equal(changes, 1);
    const bad = run({ ...project, files });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /^Error: destination$/m);
});

const { applications, runApplication } = await import("../../../../tests/programs/applications/run.mjs");
for (const name of applications) {
    test("shared application " + name, () =>
        runApplication(name, (files, args) => runProgram(files, args, name === "mixed")),
    );
}

test("the case launcher actually calls an asynchronous main", () => {
    const result = runProgram(
        {
            "console.ts": "export declare function print(text: string): void;",
            "main.ts": `import { print } from "./console.js";
            async function message(): Task<string> { return "async entry"; }
            export async function main(): Task<void> { print(await message()); }`,
        },
        [],
    );
    assert.deepEqual(result, { code: 0, output: "async entry\n", errors: "" });
});

test("one million ended awaits and a thousand nested tasks", () => {
    const folder = compile(`
async function one(): Task<int32> { return 1; }
async function nest(n: int32): Task<int32> {
    if (n === 0) return 0;
    return 1 + await nest(n - 1);
}
export async function main(): Task<void> {
    let count: int32 = 0;
    for (let i: int32 = 0; i < 1_000_000; i += 1) count += await one();
    if (count !== 1_000_000) throw new Error("count");
    const depth = await nest(1_000);
    if (depth !== 1_000) throw new Error("depth");
}`);
    const result = execute(folder, build(folder, process.env.TSONIC_RUST_CASE_RELEASE === "1"), []);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
});

test("a provider panic aborts on entry, on another thread, and in a poll", () => {
    const text = `
use tsonic_runtime::{native, native_future};
fn fail() { panic!("provider crossing"); }
fn main() {
    match std::env::args().nth(1).as_deref() {
        Some("entry") => native(fail),
        Some("thread") => { let _ = std::thread::spawn(|| native(fail)).join(); }
        Some("poll") => {
            let future = std::pin::pin!(native_future(async { fail() }, |_| Ok(())));
            let _ = future.poll(&mut std::task::Context::from_waker(std::task::Waker::noop()));
        }
        _ => unreachable!(),
    }
}`;
    const folder = application({ manifest: { start: true }, files: [{ path: "main.rs", text }] });
    const binary = build(folder, process.env.TSONIC_RUST_CASE_RELEASE === "1");
    for (const mode of ["entry", "thread", "poll"]) {
        const child = spawnSync(binary, [mode], { cwd: folder, encoding: "utf8", timeout: 15_000 });
        assert.ifError(child.error);
        assert.match(child.stderr, /provider crossing/, mode);
        assert.equal(child.signal, "SIGABRT", mode + " " + child.stderr);
    }
});

test("generic arrows preserve the type identity of their own application", () => {
    const folder = compile(`import { typeid } from "lang:ast";

function key<T>(): uint32 { return typeid<T>(); }
function direct<T>(): uint32 {
    const read = (): uint32 => typeid<T>();
    return read();
}
function nested<T>(): uint32 {
    const read = (): uint32 => {
        const inner = (): uint32 => typeid<T>();
        return inner();
    };
    return read();
}
function forwarded<T>(): uint32 {
    const read = (): uint32 => {
        const inner = (): uint32 => key<T>();
        return inner();
    };
    return read();
}
class Store {
    call: () => uint32;
    constructor(call: owned<() => uint32>) { this.call = move(call); }
}
function store<T>(): Store { return new Store(() => typeid<T>()); }
export function main(): void {
    if (direct<int32>() !== typeid<int32>() || direct<string>() !== typeid<string>()) throw new Error("direct");
    if (nested<int32>() !== typeid<int32>() || nested<string>() !== typeid<string>()) throw new Error("nested");
    if (forwarded<int32>() !== typeid<int32>() || forwarded<string>() !== typeid<string>()) throw new Error("forwarded");
    const first = store<string>();
    const second = store<int32>();
    if (first.call() !== typeid<string>() || second.call() !== typeid<int32>()) throw new Error("stored");
}
`);
    const result = execute(folder, build(folder, process.env.TSONIC_RUST_CASE_RELEASE === "1"), []);
    assert.equal(result.status, 0, result.stderr);
});
