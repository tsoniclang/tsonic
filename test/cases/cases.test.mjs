import assert from "node:assert/strict";
import test from "node:test";
import { adapter, engine, runAll } from "../support/adapter.mjs";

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

test("the SDK compiles all additional shared roots as internal functions", async () => {
    const rows = [];
    const failures = [];
    for (const row of await readCases()) {
        const { wrong } = await everyOutput(api, [row], {
            emit: selected,
            single: () => false,
            check({ project, diagnostic }) {
                if (diagnostic !== null) return diagnostic.code + " " + diagnostic.message;
                rows.push({ name: row.name, calls: [], output: project });
                return null;
            },
        });
        failures.push(...wrong);
    }
    assert.ok(rows.length > 0);
    runAll(rows);
    assert.deepEqual(failures, []);
});
