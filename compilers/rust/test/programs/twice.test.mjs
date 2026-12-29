import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { application, build, execute } from "../support/build.mjs";

function twice(expected) {
    const source = api.createProject(true);
    api.limitSource(source, 32, 65536, 65536, 100);
    api.limitAnalysis(source, 128, 10_000_000, 100);
    api.limitEvaluation(source, 10000, 100, 10000);
    const text = `
        import { int32 } from "lang:numbers";
        import { Error } from "lang:basics";

        function twice(n: int32): int32 { return n + n; }

        export function main(): void {
            if (twice(21) !== ${expected}) {
                throw new Error("answer");
            }
        }
    `;
    api.addModule(source, "app", "main.ts", Buffer.from(text));
    api.addRoot(source, "app", "main.ts");
    const checked = api.checkSource(source);
    assert.equal(checked.issue, null);
    assert.equal(checked.limit, null);
    assert.deepEqual(checked.diagnostics, []);
    assert.ok(checked.assembly);
    const result = api.emitRust(checked.assembly, api.createOptions());
    assert.equal(result.diagnostic, null);
    const folder = application(result.project);
    return execute(folder, build(folder, false), []);
}

test("synchronous application calls the selected entry", () => {
    const run = twice(42);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout, "");
    assert.equal(run.stderr, "");
});

test("the same entry reports an uncaught error for a different comparison", () => {
    const run = twice(41);
    assert.notEqual(run.status, 0);
    assert.equal(run.stdout, "");
    assert.match(run.stderr, /answer/);
});
