import assert from "node:assert/strict";
import test from "node:test";
import { groups, prepare } from "./pairs.mjs";
import { summary } from "./compiler.mjs";

test("compiler timing rounds the median after averaging the middle pair", () => {
    const report = (...values) =>
        summary(
            values.map(total => ({ total })),
            "total",
        );
    assert.deepEqual(report(10, 2), [6, 2, 10]);
    assert.deepEqual(report(9, 10, 2, 3), [6, 2, 10]);
    assert.deepEqual(report(6, 2, 10), [6, 2, 10]);
    assert.deepEqual(report(1.5, 2.5), [2, 2, 3]);
    assert.deepEqual(report(7), [7, 7, 7]);
});

for (const group of Object.keys(groups)) {
    test("the shared " + group + " programs agree with handwritten JavaScript", async () => {
        const { built, hand, raw, clocks } = await prepare(group);
        for (const [name, [, ...tail]] of Object.entries(groups[group])) {
            for (const size of [1, 4, 17]) {
                const args = [size, ...tail];
                const result = await built[name](...args);
                assert.equal(result, await hand[name](...args), name + " " + size);
                if (raw[name]) {
                    assert.equal(result, await raw[name](...args), name + " raw " + size);
                }
            }
        }
        if (group === "waits") {
            for (const [i, fn] of [built, hand].entries()) {
                for (const [name, count] of [
                    ["asyncReady", 0],
                    ["asyncWaiting", 98],
                    ["bodyWaiting", 65],
                ]) {
                    const before = clocks[i].turns;
                    assert.equal(await fn[name](100_000), 3_333_266_667n, name);
                    assert.equal(clocks[i].turns - before, count, name);
                }
                for (const name of ["tree", "delegated", "passed", "stored"]) {
                    assert.equal(fn[name](100_000), 3_333_266_667n, name);
                }
            }
        }
        if (group === "basics") {
            assert.throws(() => built.divisions(5, 0));
            assert.throws(() => hand.divisions(5, 0));
        }
        if (group === "operations") {
            for (const fn of [built, hand]) {
                assert.throws(() => fn.largeCut(1, "}{"));
            }
            for (const fn of [built, hand, raw]) {
                assert.equal(fn.largeCut(1, "é{🙂}"), 5);
                assert.equal(fn.largeCut(1, "missing"), 0);
            }
            assert.equal(built.methods(300, 42), hand.methods(300, 42));
            for (const name of ["joined", "cuts", "compared", "countedWords"]) {
                assert.equal(built[name](100, "é水🙂"), hand[name](100, "é水🙂"), name);
            }
        }
        if (group === "lists") {
            assert.throws(() => built.sorted(0));
            assert.throws(() => hand.sorted(0));
        }
    });
}
