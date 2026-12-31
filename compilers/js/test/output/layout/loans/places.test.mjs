import { examples } from "../../../support/run-text.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compile, exercise, inert } from "../../../support/project.mjs";

const cases = await examples("loans/access/changed-fields");
const tick = readFileSync(new URL("../../../../examples/application/tick.ts", import.meta.url), "utf8");

test("F02 passes the caller's field location to advance", () => {
    const output = compile({ "main.ts": tick }, { names: ["tick"] });
    assert.deepEqual(output.manifest.exports, [
        {
            module: output.modules[0],
            types: "project/main.d.ts",
            name: "tick",
            parameters: ["Location"],
            result: "Direct",
            takeBack: [],
        },
    ]);
    assert.deepEqual(output.manifest.bindings, []);
    inert(output);
    exercise(
        output,
        `
        const pixel = {red: 41};
        assert.equal(api.tick([pixel], 0), 42);
        assert.equal(pixel.red, 42);
    `,
    );
});

test("evaluate a returned receiver once and arguments from left to right", () => {
    const output = compile(
        { "main.ts": cases["evaluate-returned-receiver-once-and-arguments-left-to-right"].source },
        { names: ["run"] },
    );
    exercise(
        output,
        `
        const pixel = {red: 41}, counter = {red: 0};
        const row = { counter, pixel };
        assert.equal(api.run(row, "counter", row, "pixel"), 23);
        assert.equal(counter.red, 3);
        assert.equal(pixel.red, 42);
    `,
    );
});

test("a write survives a later fault, with its sibling intact", () => {
    const output = compile(
        { "main.ts": cases["write-survives-later-fault-with-sibling-intact"].source },
        { names: ["run"] },
    );
    exercise(
        output,
        `
        const pair = {red: 41, green: -5};
        assert.throws(() => api.run([pair], 0, 0), {category: "ZeroDivisor", operation: "Divide"});
        assert.deepEqual(pair, {red: 42, green: -5});
    `,
    );
});
