import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { engine, generated } from "../../../support/generated.mjs";

// No JS function object crosses to the worker. Its inputs are module names, locations and ordinary test data.
async function runAll(rows) {
    const inputs = rows.map(({ calls, output: { folder, exports } }) => ({ calls, folder, exports }));
    const worker = new Worker(new URL(import.meta.url), { workerData: inputs });
    let answers;
    worker.once("message", rows => {
        answers = rows;
    });
    assert.deepEqual(await once(worker, "exit"), [0]);
    assert.equal(answers?.length, inputs.length);
    return answers;
}

if (isMainThread) {
    const { compareCombinations } = await generated("combinations");
    test("holders through branches, loops, handlers, suspensions and returns", async context => {
        context.diagnostic(JSON.stringify(await compareCombinations(engine, false)));
    });
    test("holders made on another thread and transfers rejected at the boundary", async context => {
        context.diagnostic(JSON.stringify(await compareCombinations(engine, true, { runAll })));
    });
} else {
    const { callAll } = await import(new URL("../test/cases/emitted.mjs", import.meta.resolve("@tsonic/host/build")));
    const answers = [];
    for (const { calls, folder, exports } of workerData) {
        answers.push((await callAll({ folder, exports }, calls)).calls);
    }
    parentPort.postMessage(answers);
}
