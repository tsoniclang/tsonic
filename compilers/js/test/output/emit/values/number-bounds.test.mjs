import assert from "node:assert/strict";
import { compile, exercise, text } from "../../../support/project.mjs";
import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { numberBounds } = await generated("number-bounds");

test("operations and bodies with numeric bounds agree with the types written out", async context => {
    const sample = {
        every: Number(process.env.EVERY ?? 9),
        from: Number(process.env.FROM ?? 0),
        count: Number(process.env.COUNT ?? 60),
    };
    context.diagnostic(JSON.stringify(await numberBounds(engine, sample)));
});

test("the step of a counting loop wraps like every other sum", () => {
    const output = compile(
        {
            "main.ts": `
        export function count(n:uint32):int32 {
            let total = 0;
            for (let i:uint32 = 0; i < n; i += 1) total += int32(i);
            return total;
        }
        export function signed(n:int32):int32 {
            let total = 0;
            for (let i:int32 = -1; i < n; i += 1) total += i;
            return total;
        }
        export function body(n:uint32):uint32 {
            let total:uint32 = 0;
            for (let i:uint32 = 0; i < n; i += 1) { i += 1; total += i; }
            return total;
        }
        function set(i:mut<uint32>):void { i += 1; }
        export function lent(n:uint32):uint32 {
            let total:uint32 = 0;
            for (let i:uint32 = 0; i < n; i += 1) { set(i); total += i; }
            return total;
        }
        export function closed(n:uint32):uint32 {
            let total:uint32 = 0;
            for (let i:uint32 = 0; i <= n; i += 1) total += i;
            return total;
        }
        export function two(n:uint32):uint32 {
            let total:uint32 = 0;
            for (let i:uint32 = 0; i < n; i += 2) total += i;
            return total;
        }
    `,
        },
        { names: ["count", "signed", "body", "lent", "closed", "two"] },
    );
    const code = text(output, output.manifest.exports[0].module);
    const heads = code.match(/for \([^\n]+/g);
    assert.equal(heads.length, 6);
    // Only an exclusive, unit-step private counter cannot overflow at the step.
    assert.match(heads[0], /i < n; i\+\+\)/);
    assert.match(heads[1], /i < n; i\+\+\)/);
    for (const head of heads.slice(2)) {
        assert.match(head, />>> 0\)/);
    }
    exercise(
        output,
        `
        assert.equal(api.count(4), 6);
        assert.equal(api.signed(4), 5);
        assert.equal(api.body(4), 4);
        assert.equal(api.lent(4), 4);
        assert.equal(api.closed(4), 10);
        assert.equal(api.two(4), 2);
    `,
    );
});
