import assert from "node:assert/strict";
import test from "node:test";
import { engine, shared } from "../support/adapter.mjs";
import { runAll } from "../support/join.mjs";

const { calledCases, runCalls } = await shared("runner.mjs");

// Populate only from observed RUST_UNSUPPORTED diagnostics at the first authorized run.
const pending = [];

test("shared calls agree with the case results and pending inventory", async context => {
    const cases = await calledCases();
    const { ran, wrong } = await runCalls(engine(), cases, { runAll, pending });
    context.diagnostic(ran + " cases ran");
    assert.ok(ran > 0);
    assert.equal(wrong.length, 0, wrong.join("\n"));
    assert.equal(ran + pending.length, cases.length);
});
