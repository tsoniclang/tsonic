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

// Each call must restore the live allocation count, including when the
// second field fails after the first acquired heap-backed text.
test("native storage survives and releases partial objects", async () => {
    const { found } = await shared("comparison/judge.mjs");
    const compiler = engine();
    const rows = [];
    const entry = 'export function read(divisor: int32): int32 { try { const pair = new Pair(`ten${divisor}`, divisor); return pair.value; } catch (e) { return -1; } }';
    for(const [name,source] of [
     ["ordinary", ["class Pair { name: string; value: int32; constructor(name: string, divisor: int32) { this.name = name; this.value = 10 / divisor; } }",entry]],
     ["addressed",["class Pair { name: string; value: int32; constructor(name: string, divisor: int32) { this.name = name; this.value = 10 / divisor; this.read(); } read(): int32 { return this.value; } }",entry]],
     ["hook",["class Pair { name: string; value: int32; constructor(name: string, divisor: int32) { this.name = name; this.value = 10 / divisor; } @drop end(this: mut<this>): void {} }",entry]],
     ["record",['export function read(divisor: int32): int32 { try { const pair = {name: `ten${divisor}`, value: 10/divisor}; return pair.value; } catch (e) { return -1; } }']]
    ]){
     const content={library:true,accepted:["read"],source,calls:[{call:"read",with:[0],gives:-1},{call:"read",with:[2],gives:5}]};
     const {project,program,differences}=found(compiler,content);
     assert.deepEqual(differences, [], name);
     const output=await compiler.emit(project,content.calls,program);
     assert.equal(output.failed, undefined, name);
     rows.push({name,output,calls:content.calls});
    }
    const answers = runAll(rows);
    for (const result of answers) assert.deepEqual(result, [{ gives: -1 }, { gives: 5 }]);
});
