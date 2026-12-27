import test from "node:test";
import { build, execute } from "../support/build.mjs";
import { assertFailure, example } from "../support/program.mjs";

test("loan in a field, reverse hooks and failure across two calls", () => {
    const folder = example();
    for (const release of [false, true]) {
        const executable = build(folder, release);
        assertFailure(execute(folder, executable, []));
    }
});
