import test from "node:test";
import { assertFailure, example } from "../support/program.mjs";
import { miri } from "../support/miri.mjs";

test("manual field storage under Stacked Borrows and Tree Borrows", () => {
    const folder = example();
    for (const tree of [false, true]) assertFailure(miri(folder, tree));
});
