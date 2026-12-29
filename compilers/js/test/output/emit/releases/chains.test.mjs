import assert from "node:assert/strict";
import { run } from "../../../support/source.mjs";
import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { emit } from "../../../support/adapter.mjs";

const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const { compiler } = await import(new URL("current.mjs", cases));
const { chains, compareChains, compareTrees } = await import(new URL("generated/chains.mjs", cases));
const engine = compiler(api, emit);

for (const chain of chains) {
    test(chain.title, async context => {
        context.diagnostic(JSON.stringify(await compareChains(engine, [chain])));
    });
}

test("random values whose types can own each other are released as the plan says", async context => {
    context.diagnostic(JSON.stringify(await compareTrees(engine, 24)));
});

for (const count of [10, 20, 40]) {
    test(count + " fallible owners share one exit suffix", async () => {
        const order = Array.from({ length: count }, (_, i) => count - i);
        const inputs = order.map(i => "a" + i + ": owned<Sequence<int32>>").join(", ");
        const { api, text } = await run(`
        export function finish(${inputs}): int32 { return 42; }
    `);
        const calls = text.match(/\ba\d+\.return\(\)/g);
        assert.equal(calls?.length, count, "one call per owner");
        for (const failures of [[], [count], [1], [count, 3, 1]]) {
            const log = [];
            function* token(n) {
                try {
                    yield n;
                } finally {
                    log.push(n);
                    if (failures.includes(n)) {
                        throw new Error("end " + n);
                    }
                }
            }
            const tokens = order.toReversed().map(n => token(n));
            for (const item of tokens) {
                item.next();
            }
            if (failures.length) {
                assert.throws(() => api.finish(...tokens), { message: "end " + failures.at(-1) });
            } else {
                assert.equal(api.finish(...tokens), 42);
            }
            assert.deepEqual(log, order);
        }
    });
}

test("a later end replaces a pending error even with undefined", async () => {
    const { api } = await run(`
        export function finish(x: owned<Sequence<int32>>, y: owned<Sequence<int32>>): void {
            throw new Error("body");
        }
    `);
    const log = [];
    function* token(n, error) {
        try {
            yield n;
        } finally {
            log.push(n);
            throw error;
        }
    }
    const x = token(1, undefined),
        y = token(2, new Error("first"));
    x.next();
    y.next();
    let failure = new Error("returned");
    try {
        api.finish(x, y);
    } catch (error) {
        failure = error;
    }
    assert.deepEqual(log, [2, 1]);
    assert.equal(failure, undefined);
});
