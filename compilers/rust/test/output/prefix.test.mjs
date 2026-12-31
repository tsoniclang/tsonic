import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { heap, runClient } from "../support/build.mjs";
import { emitText as emit } from "./source.mjs";

const marker = `import { drop } from "lang:classes";

class Mark {
    ends: mut<int32[]>;
    constructor(ends: mut<int32[]>) { this.ends = ends; }
    @drop close(this: mut<this>): void { this.ends.push(1); }
}
function part(fail: boolean): string {
    if (fail) throw new Error("before");
    return "x";
}
function item(fail: boolean): int32 {
    if (fail) throw new Error("before");
    return 42;
}`;

function exercise(name, initial, update, size) {
    return `
export function ${name}(n: uint32, when: int32): uint32 {
    let s${initial};
    let ends: int32[] = [];
    let i: uint32 = 0;
    try {
        while (i < n) {
            const owner = new Mark(ends);
            i += 1;
            const last = i === n;
            const fail = last && when === 1;
            ${update}
            if (last && when === 2) throw new Error("after");
        }
    } catch (e) { return ${size} * 10000 + ends.len(); }
    return ${size} * 10000 + ends.len();
}`;
}

test("granted text and list prefixes grow linearly and end every owner on either side of Replace", () => {
    const { project, diagnostic } = emit(
        marker +
            exercise("text", ' = ""', 's = s + (last || i % 2 === 0 ? part(fail) : ".");', "s.byteCount()") +
            exercise("list", ": int32[] = []", "s = [...s, item(fail)];", "s.len()"),
    );
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
${heap}
fn run(grow: fn(u32, i32) -> u32, n: u32, when: i32) -> usize {
    let before = heap::REQUESTED.load(Relaxed);
    let observed = grow(n, when);
    let allocated = heap::REQUESTED.load(Relaxed) - before;
    let installed = if when == 1 { n - 1 } else { n };
    assert_eq!(observed / 10000, installed);
    assert_eq!(observed % 10000, n);
    allocated
}
fn main() {
    for grow in [library::text, library::list] {
        for when in 0..=2 {
            let small = run(grow, 512, when);
            let large = run(grow, 1024, when);
            assert!(small > 0 && large <= 3 * small, "{small} -> {large}");
        }
    }
}`,
    );
});

test("scalar list growth allocates only the destination buffers and keeps the old prefix on failure", () => {
    const { project, diagnostic } = emit(
        marker +
            `
export function grow(n: int32, fail: boolean): int32[] {
    let xs: int32[] = [];
    try {
        for (let i: int32 = 0; i < n; i += 1) {
            xs = [...xs, i, item(fail && i === 2)];
        }
    } catch (e) {}
    return move(xs);
}`,
    );
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
${heap}
fn main() {
    let before = heap::ALLOCATIONS.load(Relaxed);
    let xs = library::grow(1024, false);
    let allocations = heap::ALLOCATIONS.load(Relaxed) - before;
    assert_eq!(xs.len(), 2048);
    for i in 0..1024 { assert_eq!(&xs[2*i..2*i+2], &[i as i32, 42]); }
    assert!(allocations <= 12, "{allocations} allocations");
    assert_eq!(library::grow(5, true), [0, 42, 1, 42]);
}`,
    );
});

test("later operands see the old list and a changing operand preserves the copied prefix", () => {
    const { project, diagnostic } = emit(`
function change(xs: mut<int32[]>): int32 { xs.push(9); return int32(xs.len()); }
export function read(): int32[] {
    let xs: int32[] = [2];
    xs = [...xs, 4, int32(xs.len())];
    return move(xs);
}
export function write(): int32[] {
    let xs: int32[] = [2];
    xs = [...xs, 4, change(xs)];
    return move(xs);
}`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `fn main() {
        assert_eq!(library::read(), [2, 4, 1]);
        assert_eq!(library::write(), [2, 4, 2]);
    }`,
    );
});

test("joining a single text suffix allocates only the geometric destination buffers", () => {
    const growth = readFileSync(
        new URL("../../../tests/cost/growth.ts", import.meta.resolve("@tsonic/host/build")),
        "utf8",
    );
    const { project, diagnostic } = emit(growth);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
${heap}
fn main() {
    let piece = tsonic_runtime::Text::from("x");
    for grow in [library::local_text, library::field_text] {
        let before = heap::REQUESTED.load(Relaxed);
        assert_eq!(grow(4096, &piece), 4096);
        let size = heap::REQUESTED.load(Relaxed) - before;
        assert!(size > 0 && size < 3 * 4096, "allocated {size} bytes");
        assert_eq!(piece.as_str(), "x");
    }
}`,
    );
});

test("a finished read may retain the old text and an overlapping suffix sees its snapshot", () => {
    const { project, diagnostic } = emit(`
function indentOf(s: string): string { return s.byteCount() === 2 ? "." : "!"; }
export function snapshots(): boolean {
    let s = "a";
    s = s + "b";
    const old = s.clone();
    s = s + indentOf(s);
    s = s + s;
    let xs: int32[] = [1, 2];
    xs = [...xs, ...xs];
    return old === "ab" && s === "ab.ab." && xs.len() === 4 && xs[2] === 1 && xs[3] === 2;
}`);
    assert.equal(diagnostic, null);
    const check = project.manifest.exports[0].fails ? ".unwrap()" : "";
    runClient(project, "fn main() { assert!(library::snapshots()" + check + "); }");
});

test("only the selected arm can give its prefix, even after an abandoned replacement", () => {
    const { project, diagnostic } = emit(`
function part(fail: boolean): string {
    if (fail) throw new Error("stop");
    return "!";
}
export function choose(): boolean {
    let s = "a";
    for (let i: int32 = 0; i < 4; i += 1) {
        try { s = i === 2 ? "b" : i === 0 ? s + "." : s + part(i === 1); }
        catch (e) { if (s !== "a.") return false; }
    }
    return s === "b!";
}`);
    assert.equal(diagnostic, null);
    const check = project.manifest.exports[0].fails ? ".unwrap()" : "";
    runClient(project, "fn main() { assert!(library::choose()" + check + "); }");
});
