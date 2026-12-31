import assert from "node:assert/strict";
import { test } from "node:test";
import { addExecutor, addFrame } from "../entry/executor.mjs";

export function loopLabels(compile, client) {
    test("labels follow their loops while break and continue keep the selected cleanup destination", () => {
        const api = client();
        const body = compile(`
        export function run(outer: int32, values: int32[]): int32 {
            let sum = 0;
            outer: for (let i = 0; i < outer; i += 1) {
                entries: for (const value of values) {
                    try {
                        if (value === i) continue outer;
                        if (value < 0) break outer;
                        if (value > outer) break entries;
                    } finally { sum += 1; }
                }
            }
            unused: do { sum += 1; } while (sum < outer);
            return sum;
        }`)();
        const outerLoop = body.named("loop").find(loop => loop.value.label === "outer");
        const [entries] = body.named("traversal");
        assert.ok(outerLoop);
        assert.equal(entries.value.label, "entries");
        const unused = body.named("loop").find(loop => loop.value.testAfterBody);
        assert.equal(unused.value.label, "unused");
        const jumps = kind => body.statements.filter(row => api.variantStatement(row.row.kind) === kind);
        assert.deepEqual(
            jumps("ContinueLoop").map(row => row.value.loop.position),
            [outerLoop.position],
        );
        assert.deepEqual(
            jumps("BreakLoop")
                .map(row => row.value.loop.position)
                .sort((a, b) => a - b),
            [outerLoop.position, entries.position].sort((a, b) => a - b),
        );
        assert.equal(body.named("protected").filter(row => row.value.finalizer).length, 1);
    });

    test("an asynchronous traversal keeps its written label at the request", () => {
        const api = client();
        const body = compile(
            `
        async function* items(): AsyncSequence<int32> { yield 1; }
        export async function run(): Task<int32> {
            let sum: int32 = 0;
            pending: for await (const n of items()) {
                if (n === 0) break pending;
                sum += n;
            }
            return sum;
        }`,
            (client, project) => {
                addExecutor(client, project);
                addFrame(client, project);
            },
        )();
        const [loop] = body.named("traversal");
        assert.equal(loop.value.label, "pending");
        assert.ok(loop.value.waiting);
        const stop = body.statements.find(row => api.variantStatement(row.row.kind) === "BreakLoop");
        assert.equal(stop.value.loop.position, loop.position);
    });
}
