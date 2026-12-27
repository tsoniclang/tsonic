import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runClient } from "../support/build.mjs";
import { emit } from "./source.mjs";

const marker = `
class Mark {
    ends: mut<int32[]>;
    constructor(ends: mut<int32[]>) { this.ends = ends; }
    @drop close(this: mut<this>): void { this.ends.add(1); }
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
    } catch (e) { return ${size} * 10000 + ends.count; }
    return ${size} * 10000 + ends.count;
}`;
}

test("granted text and list prefixes grow linearly and end every owner on either side of Replace", () => {
    const { project, diagnostic } = emit(marker +
        exercise("text", ' = ""', 's = s + (last || i % 2 === 0 ? part(fail) : ".");', "s.byteCount") +
        exercise("list", ": int32[] = []", "s = [...s, item(fail)];", "s.count"));
    assert.equal(diagnostic, null);
    const heap = readFileSync(new URL("../support/heap.rs", import.meta.url), "utf8");
    runClient(project, `
${heap}
fn run(grow: fn(u32, i32) -> u32, n: u32, when: i32) -> usize {
    let before = REQUESTED.load(Relaxed);
    let observed = grow(n, when);
    let allocated = REQUESTED.load(Relaxed) - before;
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
}`);
});

test("joining a single text suffix allocates only the geometric destination buffers", () => {
    const growth = readFileSync(new URL("../cost/growth/main.ts", import.meta.url), "utf8");
    const { project, diagnostic } = emit(growth);
    assert.equal(diagnostic, null);
    runClient(project, `
${readFileSync(new URL("../support/heap.rs", import.meta.url), "utf8")}
fn main() {
    let piece = tsonic_runtime::Text::from("x");
    for grow in [library::localText, library::fieldText] {
        let before = REQUESTED.load(Relaxed);
        assert_eq!(grow(4096, &piece), 4096);
        let size = REQUESTED.load(Relaxed) - before;
        assert!(size > 0 && size < 3 * 4096, "allocated {size} bytes");
        assert_eq!(piece.as_str(), "x");
    }
}`);
});

test("a finished read may retain the old text and an overlapping suffix sees its snapshot", () => {
    const { project, diagnostic } = emit(`
function indentOf(s: string): string { return s.byteCount === 2 ? "." : "!"; }
export function snapshots(): boolean {
    let s = "a";
    s = s + "b";
    const old = copy(s);
    s = s + indentOf(s);
    s = s + s;
    let xs: int32[] = [1, 2];
    xs = [...xs, ...xs];
    return old === "ab" && s === "ab.ab." && xs.count === 4 && xs[2] === 1 && xs[3] === 2;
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
