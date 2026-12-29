import assert from "node:assert/strict";
import { compile, text } from "../../../support/project.mjs";
import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { inputs, inputExamples } = await generated("inputs");

test("input values survive later calls and agree with constant evaluation", async context => {
    context.diagnostic(
        JSON.stringify(
            await inputs(engine, {
                start: Number(process.env.INPUTS_SEED ?? 1),
                count: Number(process.env.INPUTS_COUNT ?? 300),
            }),
        ),
    );
});

// The functions that the output has for this one: a function is written from its first line to a line with one bracket.
function written(output, name) {
    const start = output.indexOf("function " + name + "(");
    return output.slice(start, output.indexOf("\n}", start));
}

// Only JavaScript decides how many copies it can omit.
test("a copy is made only where something changes the place", () => {
    const { source, calls } = inputExamples();
    const built = compile(
        { "main.ts": source },
        { names: calls.map(row => row.call), settings: { autoImport: ["lang:all"] } },
    );
    const output = text(built, built.manifest.exports[0].module),
        copies = name => written(output, name).split("copy(").length - 1;
    const expected = { read: 0, loop: 0, receiver: 1, other: 1, later: 1, earlier: 0, replaced: 1 };
    for (const [name, count] of Object.entries(expected)) {
        assert.equal(copies("go_" + name), count, name);
    }
    assert.equal(copies("apply"), 1);
    assert.equal(copies("see") + copies("two") + copies("after"), 0);
});
