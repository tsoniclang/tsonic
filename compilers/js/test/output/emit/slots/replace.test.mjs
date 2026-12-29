import { examples } from "../../../support/run-text.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, exercise, text } from "../../../support/project.mjs";

const project = compile(
    {
        "main.ts": (await examples("ownership/places/exchange-through-places"))["replace-and-exchange-place-values"]
            .source,
    },
    { names: ["run"] },
);
const output = project.modules.map(file => text(project, file)).join("\n");

// The lines of a function of the output.
function body(name) {
    const start = output.indexOf("function " + name + "(");
    assert.notEqual(start, -1, name);
    return output
        .slice(output.indexOf("\n", start) + 1, output.indexOf("\n}", start))
        .split("\n")
        .map(line => line.trim());
}

test("replace writes the place itself, without a pair for its loan", () => {
    exercise(project, 'assert.equal(api.run(5), "4 0 7 5 0 5 8 1 552 3 1 5 3 4733 756 5");');
    // The incoming base and key already identify the place. A local needs
    // neither a box nor a helper call just to exchange the value.
    for (const name of ["take", "local", "outside", "lent", "element", "expression"]) {
        assert.doesNotMatch(body(name).join("\n"), /\b(?:replace|exchange)\(|= \[|= \{/, name);
    }
    const through = (name, place) => {
        const code = body(name).join("\n");
        assert.equal(code.split(place).length - 1, 2, name);
        assert.ok(code.indexOf(place + ";") >= 0 && code.indexOf(place + ";") < code.indexOf(place + " = "), name);
    };
    through("take", "$1[this_key].count");
    through("outside", "x[x_key]");
    through("lent", "x[x_key]");
    through("element", "xs[xs_key][$1]");
});

test("a result that nobody uses is not read", () => {
    for (const [name, place] of [
        ["unused", "xs[xs_key][$1]"],
        ["unusedField", "x[x_key].n"],
    ]) {
        const access = body(name).filter(line => line.includes(place));
        assert.equal(access.length, 1, name);
        assert.ok(access[0].startsWith(place + " = "), access[0]);
    }
});
