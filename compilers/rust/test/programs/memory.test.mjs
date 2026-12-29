import assert from "node:assert/strict";
import test from "node:test";
import { assertFailure, compile, example } from "../support/program.mjs";
import { miri } from "../support/miri.mjs";

test("manual field storage under Stacked Borrows and Tree Borrows", () => {
    const folder = example();
    for (const tree of [false, true]) {
        assertFailure(miri(folder, tree));
    }
});

test("preparing a second slice argument preserves the first mutable projection", () => {
    const folder = compile(`
function edit(a: mut<int32>, b: mut<int32>): void {
    a += 10;
    b += a;
}
function change(xs: mut<Slice<int32>>): void { edit(xs[1], xs[0]); }
export function main(): void {
    let values: int32[2] = [3, 7];
    let xs: mut<Slice<int32>> = values.slice(0);
    change(xs);
    if (values[0] !== 20 || values[1] !== 17) throw new Error("overlap");
}`);
    for (const tree of [false, true]) {
        const result = miri(folder, tree);
        assert.equal(result.status, 0, result.stderr);
    }
});
