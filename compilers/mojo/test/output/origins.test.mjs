// The origins of loans in the output: Mojo infers them wherever the source of the loan is in sight.
import assert from "node:assert/strict";
import { test } from "node:test";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

const fileOf = source => {
    const { files } = projectsOf({ source }).projects[0];
    return { files, code: files.map(file => file.text).join("\n") };
};

test("an input and a local of a loan type leave the origin to Mojo", () => {
    const source = `
        class Row { readonly n: int32; constructor(n: int32) { this.n = n; } }
        class View {
            readonly row: borrow<Row, row>;
            constructor(row: Row) { this.row = row; }
        }
        function read(view: View, other: Row | null): int32 {
            return view.row.n + (other === null ? 0 : other.n);
        }
        function larger(a: Row, b: Row): int32 {
            const view = new View(a);
            return read(view, b);
        }
        export function main(): void {
            const a = new Row(3);
            const b = new Row(4);
            if (larger(a, b) !== 7) throw new Error("rows");
        }
    `;
    const { files, code } = fileOf(source);
    assert.match(code, /def read\(view: View, var other: Optional\[Pointer\[Row, _\]\]\)/);
    assert.doesNotMatch(code, /UnsafeAnyOrigin/);
    assert.equal(runOutput(files, "inferred-input"), "");
});

test("a choice between two loans for a change returns both of them", () => {
    const source = `
        class Level { n: int32; constructor(n: int32) { this.n = n; } }
        class Levels {
            left: Level;
            right: Level;
            constructor() { this.left = new Level(1); this.right = new Level(2); }
        }
        function choose(levels: mut<Levels>, left: boolean): mut<Level, levels> {
            return left ? levels.left : levels.right;
        }
        export function main(): void {
            let levels = new Levels();
            choose(levels, true).n = 5;
            choose(levels, false).n = 6;
            if (levels.left.n !== 5 || levels.right.n !== 6) throw new Error("levels");
        }
    `;
    const { files, code } = fileOf(source);
    assert.match(code, /def choose\(mut levels: Levels, left: Bool\) -> Pointer\[Level, origin_of\(levels\)\]/);
    assert.equal(runOutput(files, "choice"), "");
});

test("all applications of a class with a type function share one struct", () => {
    const source = `
        class Box<T> { readonly value: T; constructor(value: owned<T>) { this.value = move(value); } }
        class Wrap<T> { readonly value: T; readonly n: int32; constructor(value: owned<T>) { this.value = move(value); this.n = 1; } }
        class Tag<F extends typefn<1>> { readonly item: F<int32>; constructor(item: owned<F<int32>>) { this.item = move(item); } }
        export function main(): void {
            const box = new Tag<Box>(new Box<int32>(3));
            const wrap = new Tag<Wrap>(new Wrap<int32>(4));
            if (box.item.value + wrap.item.value + wrap.item.n !== 8) throw new Error("tags");
        }
    `;
    const { files, code } = fileOf(source);
    assert.equal(code.match(/^struct Tag\b/gm)?.length, 1);
    assert.match(code, /^struct Tag\[ItemStorage: /m);
    assert.equal(runOutput(files, "type-function"), "");
});
