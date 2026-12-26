import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

for (const conditional of [false, true]) {
    test("a moved capture is refilled before the next call, conditional = " + conditional, () => {
        const { project, diagnostic } = emit(`
class R {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<R>): void {}
}
function eat(r: owned<R>): void {}
export function run(): void {
    let r = new R(1);
    let k = move((take: boolean): void => {
        ${conditional ? "if (take) " : ""}{ eat(move(r)); }
        r = new R(2);
    });
    k(true);
    k(false);
}`);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.match(text, /&raw const [^;]*environment\d+\)\.field0[^;]*\.read\(\)/);
        assert.match(text, /&raw mut [^;]*environment\d+\)\.field0[^;]*\.write\(/);
    });
}

test("the frozen program cannot supply unused requirements without a delivery", () => {
    const { project, diagnostic } = emit(`
interface Read { number(): int32; other(x: int32): boolean; }
export function use(x: Read): int32 { return x.number(); }`);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "RUST_UNSUPPORTED");
    assert.match(diagnostic.message, /interface delivery/);
});

test("two runtime reads borrow the same module list", () => {
    const { project, diagnostic } = emit(`
const row: int32[] = [4, 6, 8];
export function pair(i: uint32, j: uint32): int32 { return row[i] + row[j]; }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/static VALUE_\d+: std::sync::LazyLock/g)?.length, 1);
    assert.equal(text.match(/vec!\[/g)?.length, 1);
    assert.match(text, /crate::tsonic_types::VALUE_\d+\.get\(\)/);
});

test("a narrowed copy does not require Clone on an excluded mutable loan", () => {
    const { project, diagnostic } = emit(`
class Edit {
    v: mut<int32, v>;
    constructor(v: mut<int32>) { this.v = v; }
}
type Member = string | int32 | Edit;
function plain(m: Member): string | int32 {
    if (is<Edit>(m)) return 0;
    return copy(m);
}
export function go(flag: boolean): int32 {
    let x: int32 = 7;
    let e = new Edit(x);
    const r = flag ? plain(e) : plain(42);
    return is<int32>(r) ? r : 0;
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /let payload = payload\.as_ref\(\)\.clone\(\)/);
    assert.match(text, /unreachable!\("excluded union arm"\)/);
});

test("widening a read loan keeps the borrowed object address", () => {
    const { project, diagnostic } = emit(`
class Item { n: int32; constructor(n: int32) { this.n = n; } }
function read(x: Item | int32): int32 {
    if (is<int32>(x)) return x;
    return x.n;
}
function pass(x: Item): int32 { return read(x); }
export function go(n: int32): int32 { return pass(new Item(n)); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /enum Union_\d+_Loan/);
    assert.match(text, /core::ptr::NonNull</);
    assert.match(text, /\.as_ptr\(\)/);
});

test("loans from anonymous constants outlive the call expression", () => {
    const { project, diagnostic } = emit(`
function identity(x: string): borrow<string, x> { return x; }
export function read(): string { return identity("alive"); }`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /static VALUE_\d+: tsonic_runtime::Fixed<tsonic_runtime::Text>/);
    assert.match(text, /self::VALUE_\d+\.get\(\)/);
});

test("a suspended close bypasses the catch but resumes the finalizer", () => {
    const { project, diagnostic } = emit(`
async function inner(): Task<void> {}
export async function run(): Task<int32> {
    let n: int32 = 0;
    try { await inner(); }
    catch (e) { n = 1; }
    finally { n += 2; }
    return n;
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /if error\.closing \{[^}]*break 'finish/);
    assert.match(text, /pending\d+\.take\(\)\.expect\("pending close"\)/);
});

test("a library async entry checks for a loop even without a suspension", () => {
    const { project, diagnostic } = emit("export async function run(): Task<int32> { return 1; }");
    assert.equal(diagnostic, null);
    assert.match(project.files.find(file => file.path === "lib.rs").text, /pub async fn .*start::checked\(.*\.await/);
});

test("a library may start tasks after checking its caller's loop", () => {
    const { project, diagnostic } = emit(`
        async function work(): Task<int32> { return 3; }
        export function run(): Task<int32> { return work(); }
    `);
    assert.equal(diagnostic, null);
    assert.match(project.files.find(file => file.path === "lib.rs").text, /start::require\(.*\)\?; let result/);
    assert.ok(project.files.some(file => file.text.includes("task::begin(")));
});

test("recursive constant arms allocate the same blocks as runtime values", () => {
    const { project, diagnostic } = emit(`
        type Link = { n: int32, next: Link | null };
        const head: Link = { n: 1, next: { n: 2, next: null } };
        export function first(): int32 { return head.n; }
    `);
    assert.equal(diagnostic, null);
    const source = project.files.find(file => file.path === "tsonic_types.rs").text;
    assert.match(source, /LazyLock/);
    assert.match(source, /Some\(tsonic_runtime::Block::new\(/);
});

test("zero-length fields preserve a reference class's address stride", () => {
    const { project, diagnostic } = emit(`
        @reference class Cell {
            a: int32[0];
            constructor() { this.a = []; }
        }
        export function different(): boolean {
            const cells: Cell[] = [new Cell(), new Cell()];
            return cells[0] !== cells[1];
        }
    `);
    assert.equal(diagnostic, null);
    assert.match(project.files.find(file => file.path === "tsonic_types.rs").text, /stride: .*size_of::<\(\[i32; 0\],\)>/);
});

for (const [operation, body, call] of [
    ["destructuring", "const [x] = move(xs); return x;", "items.next()"],
    ["pop", "return xs.pop();", "list::pop("],
]) {
    test(operation + " lifts a non-null element union into the nullable result enum", () => {
        const { project, diagnostic } = emit(`
            export function read(xs: owned<(int32 | string)[]>): int32 | string | null {
                ${body}
            }
        `);
        assert.equal(diagnostic, null);
        const source = project.files.find(file => file.text.includes(call)).text;
        assert.match(source, /None => None/);
        assert.match(source, /Some\(crate::tsonic_types::Union_\d+::Arm\d+\(payload\)\) => Some\(/);
    });
}
