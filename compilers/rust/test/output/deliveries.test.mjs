import assert from "node:assert/strict";
import test from "node:test";
import { application, build, execute } from "../support/build.mjs";
import { emit } from "./source.mjs";

function checked(source, executable = true) {
    const { project, diagnostic } = emit(source, executable);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const types = project.files
        .filter(file => file.path === "tsonic_types.rs" || file.path === "app/main.rs")
        .map(file => file.text)
        .join("\n");
    return { types, project, code: project.files.map(file => file.text).join("\n") };
}

function run(project) {
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
}

test("private deliveries keep arrows and each method independent", () => {
    const { project, types, code } = checked(`
interface Source { read(): int32; fail(): int32; }
class First implements Source {
    read(): int32 { return 3; }
    fail(): int32 { throw new Error("first"); }
}
class Second implements Source {
    read(): int32 { return 4; }
    fail(): int32 { return 5; }
}
function apply(f: () => int32): int32 { return f(); }
function read(x: Source): int32 { return x.read(); }
function fail(x: Source): int32 { return x.fail(); }
function plain(): int32 { return 6; }
export function main(): void {
    const n = read(new First());
    const capture = (): int32 => n;
    if (apply(capture) !== 3 || apply(plain) !== 6 || read(new Second()) !== 4) throw new Error("plain");
    if (fail(new Second()) !== 5) throw new Error("second");
    try { fail(new First()); } catch (error) { return; }
    throw new Error("missed failure");
}`);
    assert.match(types, /Plain\(fn\(\) -> i32\),\s*Captures\d+\(Captures\d+\)/);
    assert.match(types, /fn read\(&self\) -> i32;/);
    assert.match(types, /fn fail\(&self\) -> Result<i32,/);
    assert.doesNotMatch(code, /expect\("verified infallible call"\)/);
    run(project);
});

for (const order of ["plain, fails", "fails, plain"]) {
    test("mixed private deliveries in order " + order, () => {
        const { types } = checked(
            `
function plain(): int32 { return 6; }
function fails(): int32 { throw new Error("failed"); }
function both(x: () => int32, y: () => int32): void { x(); y(); }
export function main(): void { both(` +
                order +
                `); }`,
        );
        assert.match(types, /pub type Function\d+ = fn\(\) -> Result<i32,/);
    });
}

test("boundary deliveries and task starts retain the failure convention", () => {
    for (const entry of [
        "export function take(f: () => int32): int32 { return f(); } export function run(): int32 { return take(one); }",
        "export function give(): () => int32 { return one; }",
    ]) {
        const arrow = checked("function one(): int32 { return 1; } " + entry, false);
        assert.match(arrow.types, /Plain\(fn\(\) -> Result<i32,/);
    }
    const boundary = checked(
        `
export interface Source { read(): int32; }
class First implements Source { read(): int32 { return 1; } }
export function read(x: Source): int32 { return x.read(); }
export function run(): int32 { return read(new First()); }`,
        false,
    );
    assert.match(boundary.types, /fn read\(&self\) -> Result<i32,/);
    const task = checked(
        `
async function start(): Task<int32> { return 3; }
export function run(): Task<int32> {
    const f: () => Task<int32> = start;
    return f();
}`,
        false,
    );
    assert.match(task.code, /use tsonic_runtime::task::(?:\{[^}]*\bstarted\b[^}]*\}|started);/);
    assert.match(task.code, /\bstarted\(/);
});

test("a private call keeps a failure from release at the end of its scope", () => {
    const { project, types, code } = checked(`import { Sequence } from "lang:sequences";

function* numbers(fail: owned<boolean>): Sequence<int32> {
    try { yield 2; yield 3; }
    finally { if (fail) throw new Error("end"); }
}
function read(f: () => int32): int32 {
    for (const n of numbers(true)) { if (n === 2) return f(); }
    return 0;
}
export function main(): void {
    try { read((): int32 => 4); } catch (error) { return; }
    throw new Error("missed release");
}`);
    assert.doesNotMatch(code, /ControlFlow::Break\(\(0u32,/);
    assert.match(types, /pub type Function\d+ = fn\(\) -> i32;/);
    run(project);
});

test("a plain private invocation stays plain through its ordinary callers", () => {
    const { project, code } = checked(`
function one(): int32 { return 1; }
function apply(f: () => int32): int32 { return f(); }
function outer(): int32 { return apply(one); }
export function main(): void { if (outer() !== 1) throw new Error("outer"); }`);
    assert.doesNotMatch(code, /-> Result<i32,/);
    assert.doesNotMatch(code, /expect\("verified infallible call"\)/);
    run(project);
});

test("a plain replacement callback runs in the common pattern library", () => {
    const { project, code } = checked(`
import { replaceAll } from "common:text";
import { RegExp } from "common:pattern";
export function main(): void {
    const text = "aa";
    if (text.replaceAll(new RegExp("a"), m => "b") !== "bb") throw new Error("pattern");
}`);
    assert.match(code, /\breplace_all\w*\(/);
    run(project);
});

test("plain calls leave no catch or finalizer arm for an impossible failure", () => {
    const { project, code } = checked(`
function one(): int32 { return 1; }
function apply(f: () => int32): int32 {
    try {
        try { return f(); } finally { one(); }
    } catch (error) { throw new Error("unreachable catch"); }
}
export function main(): void { if (apply(one) !== 1) throw new Error("outer"); }`);
    assert.doesNotMatch(code, /'catch\d+|-> Result<i32,|mut _?pending\d+/);
    run(project);
});

test("a stored read capture and a plain item use the same typed callable", () => {
    const { project, code, types } = checked(`
function apply(f: () => int32): int32 { return f(); }
function one(): int32 { return 1; }
export function main(): void {
    const n = one();
    const f = (): int32 => n;
    if (apply(f) !== 1 || apply(one) !== 1) throw new Error("stored");
}`);
    assert.match(types, /Plain\(fn\(\) -> i32\),\s*Captures\d+\(Captures\d+\)/);
    assert.match(code, /let f = [\w:]+::Captures\d+\(Captures\d+ \{ field0: n \}\);/);
    assert.match(code, /\bf\.call\(\)/);
    assert.doesNotMatch(code, /Box::new\(|dyn /);
    assert.doesNotMatch(code, /function::Code|\.environment\(\)|\*mut Captures|spacecapture/);
    run(project);
});

test("an owned read capture uses a typed receiver after leaving its maker", () => {
    const { project, code } = checked(`
function make(n: owned<int32>): () => int32 { return move((): int32 => n); }
function apply(f: owned<() => int32>): int32 { return f(); }
export function main(): void { if (apply(make(5)) !== 5) throw new Error("moved read"); }`);
    assert.match(code, /\n    [\w:]+::Captures\d+\(Captures\d+ \{ field0: n \}\)\n\}/);
    assert.match(code, /environment: &[\w:]*Captures\d+/);
    assert.doesNotMatch(code, /Box::new\(|dyn /);
    assert.doesNotMatch(code, /\.environment\(\)|&raw mut .*environment/);
    run(project);
});

test("an exclusive supplier updates the same moved capture twice", () => {
    const { project, code } = checked(`
export function main(): void {
    let n: int32 = 0;
    let next = move((): int32 => { n += 1; return n; });
    if (next() !== 1 || next() !== 2) throw new Error("counter");
}`);
    assert.match(code, /let mut next = Captures\d+ \{ field0: n \};/);
    assert.match(code, /environment: &mut [\w:]*Captures\d+/);
    assert.doesNotMatch(code, /Box::new\(|dyn /);
    run(project);
});

test("only an arrow with captures carries an environment in a mixed callable scope", () => {
    const { project } = checked(`
function one(): int32 { return 1; }
function make(n: owned<int32>): () => int32 { return move((): int32 => n); }
function call(f: () => int32): int32 { return f(); }
export function main(): void {
    const a: () => int32 = one;
    const b = (): int32 => 4;
    const c = make(6);
    if (call(a) !== 1 || call(b) !== 4 || call(c) !== 6) throw new Error("mixed");
}`);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /let a = [\w:]+::Plain\(one\);\s*let b = [\w:]+::Plain\(closure_\d+\);/);
    assert.match(body, /-> [\w:]+ \{\s*[\w:]+::Captures\d+\(/);
    assert.doesNotMatch(body, /Box::new\(|try_release|expect\(/);
    run(project);
});

test("a replacement and an ordinary call use the stored callback convention", () => {
    const { project, code } = checked(`
import { replaceAll } from "common:text";
import { RegExp } from "common:pattern";
export function main(): void {
    const text = "aa";
    const choose = true;
    if (text.replaceAll(new RegExp("a"), m => choose ? "b" : "c") !== "bb") throw new Error("callback");
}`);
    assert.match(code, /\breplace_all\w*\(/);
    assert.match(code, /\.call\(/);
    assert.doesNotMatch(code, /by\.environment\(\)/);
    run(project);
});

test("a private function item and an empty arrow need no environment or owner end", () => {
    const { project, types } = checked(`
function one(): int32 { return 1; }
class Holder {
    f: () => int32;
    constructor(f: owned<() => int32>) { this.f = move(f); }
}
function apply(f: owned<() => int32>): int32 { return f(); }
export function main(): void {
    const holder = new Holder(one);
    if (holder.f() !== 1 || apply((): int32 => 4) !== 4) throw new Error("value");
}`);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(types, /pub type Function\d+ = fn\(\) -> i32;/);
    assert.doesNotMatch(types, /Stored\(|impl (?:tsonic_runtime::)?(?:Try)?Release/);
    assert.doesNotMatch(body, /\.call\(|::Plain|try_release\(|\.environment\(/);
    assert.match(body, /\(holder\.f\)\(\)/);
    run(project);
});

test("a plain item adapts to the selected fallible pointer once", () => {
    const { project, types } = checked(`
function one(): int32 { return 1; }
function fail(): int32 { throw new Error("failed"); }
function call(f: () => int32): int32 { return f(); }
export function main(): void {
    if (call(one) !== 1) throw new Error("plain");
    try { call(fail); } catch (error) { return; }
    throw new Error("lost");
}`);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(types, /pub type Function\d+ = fn\(\) -> Result<i32,/);
    assert.match(body, /\|\| Ok\(one\(/);
    assert.doesNotMatch(body, /::Plain|\.call\(|LazyLock|::Fixed/);
    run(project);
});

test("a read of a nullable field keeps the whole union at the call", () => {
    const { project, code } = checked(`
type Settings = { shell: boolean | string | null };
function select(shell: boolean | string | null, command: boolean): boolean | string | null {
    if (command && !is<string>(shell)) return true;
    return shell;
}
function run(settings: Settings): boolean | string | null { return select(settings.shell, true); }
export function main(): void {
    const first = run({ shell: "ok" });
    const second = run({ shell: null });
    if (!is<string>(first) || first !== "ok" || !is<boolean>(second) || !second) throw new Error("loan");
}`);
    assert.match(code, /fn select\(shell: &Option<(?:BooleanOrString|StringOrBoolean)>/);
    assert.match(code, /select\(&settings\.shell, true\)/);
    assert.match(code, /matches!\(\*shell,/);
    assert.doesNotMatch(code, /(?:BooleanOrString|StringOrBoolean)Loan/);
    run(project);
});

test("an interface can drop its thread guarantee in the same box", () => {
    const { project, types } = checked(`import { Send } from "lang:capabilities";

interface Shape { area(): int32; }
class Box implements Shape { area(): int32 { return 5; } }
type Mobile = Shape & Send;
function erase(x: owned<Mobile>): Shape { return move(x); }
export function main(): void {
    const shape: Mobile = new Box();
    const local = erase(move(shape));
    if (local.area() !== 5) throw new Error("shape");
}`);
    assert.match(types, /trait Shape: Send \+ crate::main::Shape2 \{/);
    run(project);
});

test("an identity cast after substitution keeps the stored enum for a second arm test", () => {
    const { project, code } = checked(`
class P {}
class K {}
class X {}
function classify<T>(input: mut<T[]>, skip: boolean): int32 {
    let a: T | K | P | null = null;
    a = input.pop();
    if (skip && !is<P>(a)) return 1;
    if (is<K | P>(a)) return 2;
    return 3;
}
export function main(): void {
    let ks: K[] = [new K(), new K()];
    let xs: X[] = [new X(), new X()];
    if (classify<K>(ks, false) !== 2 || classify<X>(xs, false) !== 3) throw new Error("arm");
    if (classify<K>(ks, true) !== 1 || classify<X>(xs, true) !== 1) throw new Error("skip");
    if (classify<K>(ks, false) !== 3) throw new Error("empty");
}`);
    assert.equal(code.match(/\bfn classify</g)?.length, 1);
    run(project);
});
