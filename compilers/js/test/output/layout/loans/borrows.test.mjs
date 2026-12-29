import { examples, native } from "../../../support/run-text.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compile, exercise } from "../../../support/project.mjs";
import { counted } from "../../../support/calls.mjs";

const cases = await examples("loans/origins/caller-storage");

test("a failing update preserves the JavaScript object supplied by the caller", async () => {
    const api = await native(cases["short-circuit-coalesce-assignment"], ["set"]);
    for (const add of [false, true]) {
        const b = { data: [10, 20] };
        const division = { category: "ZeroDivisor" };
        assert.throws(() => api.set([b], 0, 1, 0, 0, add), division);
        assert.throws(() => api.set([b], 0, 2, 1, 0, add), { category: "Bounds" });
        assert.throws(() => api.set([b], 0, 1, 1, 0, add), division);
        assert.deepEqual([...b.data], [10, 20]);
        api.set([b], 0, 1, 1, 3, add);
        assert.deepEqual([...b.data], [10, add ? 24 : 4]);
    }
});

test("a mutable result selects actual caller storage, and the parent resumes after a reborrow", () => {
    const source = cases["mutable-result-reborrow"].source;
    exercise(
        compile({ "main.ts": source }, { names: ["run", "consume"] }),
        `
        for (const take of [false, true]) {
            const a = {left:40, right:17}, b = {left:4, right:10};
            const cells = [a, b];
            assert.equal(api.run(cells, 0, cells, 1, take), take ? 42 : 40);
            assert.deepEqual(a, {left: take ? 42 : 40, right:17});
            assert.deepEqual(b, {left:5, right:take ? 10 : 12});
        }
        assert.equal(api.consume(), 41);
    `,
    );
});

test("a handler sees the written payload before the exact whole-slot clear", () => {
    const source = cases["handler-before-clear"].source;
    exercise(
        compile({ "main.ts": source }, { names: ["change", "staged"] }),
        `
        const box = {value:41, other:3};
        assert.equal(api.change([box], 0, 0), 42);
        assert.deepEqual(box, {value:42, other:3});
        assert.equal(api.change([box], 0, 1), 0);
        assert.deepEqual(box, {value:null, other:3});
        assert.equal(api.change([box], 0, 0), -1);
        box.value = 41;
        assert.equal(api.staged([box], 0), 42);
        assert.deepEqual(box, {value:null, other:4});
    `,
    );
});

test("two distant constant indices are separate grants even in a large fixed array", () => {
    const source = cases["distant-constant-indices"].source;
    exercise(
        compile({ "main.ts": source }, { names: ["change"] }),
        `
        const values = new Array(65536).fill(0);
        api.change({ data: values }, "data");
        assert.equal(values[2], 1);
        assert.equal(values[65000], 2);
        assert.equal(values.reduce((sum, x) => sum + x, 0), 3);
    `,
    );
});

test("readers borrow caller storage and moved closures keep their own snapshot", () => {
    const source = cases["readers-moved-closures"].source;
    const output = compile({ "main.ts": source }, { names: ["choose", "read"] });
    const count = counted(output.cwd, env =>
        exercise(
            output,
            `
        assert.equal(api.choose(true), 1);
        assert.equal(api.choose(false), 2);
        assert.equal(api.read(21), 42);
    `,
            { env },
        ),
    );
    // One function `run` for all closures: each of the three calls of the script reaches it, the last one twice.
    assert.deepEqual(count("run"), [4]);
});

test("example selector writes through a callable return and takes the channel location", () => {
    const source = readFileSync(new URL("../../../../examples/audio/selector.ts", import.meta.url), "utf8");
    const output = compile({ "main.ts": source }, { names: ["amplify"] });
    assert.deepEqual(output.manifest.exports[0].parameters, ["Location", "Direct"]);
    exercise(
        output,
        `
        const channel = { level: 3 };
        api.amplify({ current: channel }, "current", 39);
        assert.equal(channel.level, 42);
    `,
    );
});

test("replacement through a returned location is visible on the throwing edge", () => {
    const source = cases["replacement-throwing-edge"].source;
    exercise(
        compile({ "main.ts": source }, { names: ["run"] }),
        `
        for (const by of [0, 1]) {
            const before = {n:41};
            const slot = {item:before, other:9};
            assert.equal(api.run([slot], 0, by), by === 0 ? 42 : 0);
            assert.deepEqual(slot, {item:{n:42}, other:9});
            assert.notEqual(slot.item, before);
        }
    `,
    );
});

test("receiver and array payloads retain the update through failure and permit a later clear", () => {
    const source = cases["receiver-array-clear"].source;
    exercise(
        compile({ "main.ts": source }, { names: ["receiver", "array"] }),
        `
        const b={value:41}, a=[41,5];
        for (const [fn,value] of [[api.receiver,b],[api.array,a]]) {
            assert.equal(fn([value], 0, 0),42);
            assert.equal(fn([value], 0, 1),0);
            assert.equal(fn([value], 0, 0),-1);
        }
        assert.deepEqual(b,{value:null});
        assert.deepEqual(a,[null,5]);
    `,
    );
});
