import assert from "node:assert/strict";
import { followCleanup } from "../bodies/execution/selected/cleanup.mjs";

export function selectedFinalizer(api, compile) {
    for (const caught of [false, true]) {
        for (const fails of [false, true]) {
            const body = compile(`
            interface Maker<T> { make(n: int32): origins<T, never>; }
            class Local implements Maker<int32> {
                constructor() {}
                make(n: int32): int32 {
                    ${fails ? 'if (n < 0) throw new Error("input");' : ""}
                    return n;
                }
            }
            export function run(n: int32): int32 {
                const job: Maker<int32> = new Local();
                let result: int32 = 0;
                try { result = job.make(n); }
                ${caught ? "catch (e) { result = -1; }" : ""}
                finally { result += 1; }
                return result;
            }
        `)();
            const region = body.named("protected")[0].value;
            const finalizer = body.statements[region.finalizer.position].value;
            const rows = [body.event(finalizer.fallthrough).outcomes.value].flat();
            assert.equal(rows.length, fails ? 2 : 1);
            const entries = [body.event(finalizer.enter).outcomes.value].flat();
            for (const row of rows) {
                const wait = row.context.waiting[0];
                assert.deepEqual(entries[wait.entry].context, row.context);
            }
        }
    }
}

// The last protected statement hands its normal and handled exits back to the finalizer.
export function trailingHandler(compile, driver) {
    const endings = [
        "try { const inner = pending(); } catch {}",
        'try { throw new Error("caught"); } catch {}',
        "try { const inner = pending(); } catch { note(2); } note(3);",
        "try { const inner = pending(); } catch { note(2); }",
        "note(3);",
    ];
    for (const text of endings) {
        for (const async of [false, true]) {
            const body = compile(
                `
                function note(i: int32): void {}
                function* pending(): Sequence<int32> { try { yield 1; } finally { throw new Error("start"); } }
                class Bad {
                    constructor() {}
                    @drop end(this: mut<Bad>): void { const t = pending(); }
                }
                export ${async ? "async " : ""}function run(): ${async ? "Task<int32>" : "int32"} {
                    try { const first = new Bad(); } finally { ${text} }
                    return 98;
                }
            `,
                async ? driver : null,
            )();
            const outer = body.named("protected")[0].value;
            const block = body.statements[outer.finalizer.position].value;
            const exit = body.event(block.fallthrough);
            assert.equal(exit.resumesWaiting, true, body.source);
            const rows = exit.outcomes.value;
            assert.equal(rows.length, 2, body.source);
            assert.equal(new Set(rows.map(row => row.context.waiting[0].pending.reason.tag)).size, 2);
            for (const row of rows) {
                assert.ok(row.completed);
            }
        }
    }
}

export function invokedCallee(api, compile) {
    const body = compile(`
        class Token {
            constructor() {}
            @drop end(this: mut<Token>): void {}
        }
        function consume(token: owned<Token>, n: int32): int32 {
            if (n < 0) throw new Error("invocation");
            return n;
        }
        function argument(n: int32): int32 {
            if (n === 0) throw new Error("argument");
            return n;
        }
        export function run(n: int32): int32 {
            const token = new Token();
            const job: once<(v: int32) => int32> = move((v: int32): int32 => consume(move(token), v));
            return move(job)(argument(n));
        }
    `)();
    const call = body.named("call").find(row => row.value.callee !== null);
    const saved = call.value.callee.save;
    assert.ok(saved);
    const argument = body.expression(call.value.inputs[0]).value;
    const preparation = body.event(argument.invoke).outcomes.value;
    const invocation = body.event(call.value.invoke).outcomes.value;
    const plan = api.cleanupOf(body.sample, false);
    for (const [exit, expected] of [
        [preparation.failed, 1],
        [invocation.completed, 0],
        [invocation.failed, 0],
    ]) {
        const ended = [];
        followCleanup(api, plan, exit.value.transfer.entry, null, {
            end: work => {
                ended.push(work.value.root.value.position);
            },
        });
        assert.equal(ended.filter(id => id === saved.position).length, expected);
    }
}
