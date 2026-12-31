// Actions of the language on lists, slices, places and scalars, compiled as ordinary programs and run.
import assert from "node:assert/strict";
import test from "node:test";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

function runApplication(source, label) {
    const { files } = projectsOf({ source }).projects[0];
    assert.equal(runOutput(files, label), "");
}

test("scalar conversions keep their values and refuse the invalid ones", () => {
    runApplication(
        `
        function point(n: uint32): uint32 { return char(n).code; }
        function ascii(c: char): uint8 { return c.code8; }
        function unit(c: char): uint16 { return c.code16; }
        function fail(message: string): void { throw new Error(message); }
        export function main(): void {
            if (point(1114111) !== 1114111 || point(57344) !== 57344 || point(55295) !== 55295) throw new Error("point");
            if (ascii(char(127)) !== 127 || unit(char(65535)) !== 65535) throw new Error("narrow");
            let count: int32 = 0;
            try { point(55296); } catch (e) { count += 1; }
            try { point(57343); } catch (e) { count += 1; }
            try { point(1114112); } catch (e) { count += 1; }
            try { ascii(char(128)); } catch (e) { count += 1; }
            try { unit(char(65536)); } catch (e) { count += 1; }
            try { fail("kept"); } catch (e) { if (e.message === "kept") count += 1; }
            if (count !== 6) throw new Error("wrong catch");
        }`,
        "scalar-actions",
    );
});

test("list calls keep both spread modes and leave the list intact on a failed swap", () => {
    runApplication(
        `
        function initial(): int32[] {
            let first: int32[] = [1, 2];
            return [...move(first), 3];
        }
        function longer(xs: int32[]): int32[] { return [...xs, 4]; }
        export function main(): void {
            const source = initial();
            let xs = longer(source);
            xs.reserve(3);
            xs.push(5);
            xs.insert(4, 9);
            xs.swap(0, 5);
            let failed = false;
            try { xs.swap(1, xs.len()); } catch (e) { failed = true; }
            if (!failed || source.len() !== 3 || xs.len() !== 6 || xs[0] !== 5 || xs[1] !== 2) throw new Error("swap");
            const last = xs.pop();
            if (last === null || last !== 1 || xs.remove(4) !== 9) throw new Error("remove");
            xs.resize(6, 7);
            if (xs[5] !== 7 || xs[3] !== 4) throw new Error("grow");
            xs.resize(2, 8);
            if (xs.len() !== 2 || xs[1] !== 2) throw new Error("shrink");
            xs.clear();
            if (xs.len() !== 0 || xs.pop() !== null) throw new Error("empty");
        }`,
        "list-actions",
    );
});

test("a writable part and both split results change the same storage", () => {
    runApplication(
        `
        function edit(xs: mut<int32[]>): void {
            let view: mut<Slice<int32>> = xs.slice(1);
            view.swap(0, 1);
        }
        function halves(xs: mut<int32[]>): void {
            let [left, right]: mut<Slice<int32>> = xs.split(2);
            left[0] = right[0];
            right[1] = left[1];
        }
        export function main(): void {
            let xs: int32[] = [1, 2, 3, 4];
            edit(xs);
            halves(xs);
            const fixed: int32[3] = [1, 2, 3];
            if (fixed.len() !== 3 || xs.slice(1, 3).len() !== 2) throw new Error("length");
            if (xs[0] !== 2 || xs[1] !== 3 || xs[2] !== 2 || xs[3] !== 3) throw new Error("split");
        }`,
        "slice-actions",
    );
});

test("whole-place replacement returns the old value and installs the new one", () => {
    runApplication(
        `
        export function main(): void {
            let xs: int32[] = [3, 5];
            const old = replace(xs[1], 7);
            if (old !== 5 || xs[0] !== 3 || xs[1] !== 7) throw new Error("element");
            const prior = replace(xs, [9]);
            if (prior.len() !== 2 || prior[1] !== 7 || xs.len() !== 1 || xs[0] !== 9) throw new Error("list");
        }`,
        "replace-value",
    );
});

test("ordinary declarations own their fields even with library names", () => {
    runApplication(
        `
        class Map {
            count: int32;
            constructor(n: int32) { this.count = n; }
        }
        class Set {
            key: Map;
            constructor() { this.key = new Map(7); }
        }
        export function main(): void {
            let set = new Set();
            set.key.count += 2;
            if (set.key.count !== 9) throw new Error("field");
        }`,
        "tables",
    );
});
