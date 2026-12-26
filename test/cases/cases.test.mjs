import assert from "node:assert/strict";
import test from "node:test";
import { adapter, check, engine, runAll } from "../support/adapter.mjs";

const load = file => import(new URL("../test/cases/" + file, import.meta.resolve("@tsonic/host/build")));
const { compiler } = await load("current.mjs");
const { readCases } = await load("read.mjs");
const { calledCases, everyOutput, runCalls } = await load("runner.mjs");
const api = await engine();
const { selected, emit } = adapter(api);

test("the published C# entries answer every shared call", async () => {
    const cases = await calledCases();
    const { ran, wrong } = await runCalls(compiler(api, emit), cases, { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, cases.length);
    assert.ok(ran > 0);
});

test("the SDK accepts each additional publishable shared root", async () => {
    const { emitted, wrong } = await everyOutput(api, await readCases(), {
        emit: selected, single: output => output.diagnostic?.code === "CSHARP_EXPORT", check,
    });
    assert.deepEqual(wrong, []);
    assert.ok(emitted > 0);
});
