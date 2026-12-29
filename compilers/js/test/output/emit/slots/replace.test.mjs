import { contract } from "../../../support/run-text.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { installed, exercise, text } from "../../../support/project.mjs";

const project = installed(contract("ownership/places/exchange-through-places/replace-and-exchange-place-values"), [
    "run",
]);
const output = text(project, project.manifest.exports[0].module);

// The lines of a function of the output.
function body(name) {
    const method = name === "take";
    const start = output.indexOf((method ? "    " : "function ") + name + "(");
    assert.notEqual(start, -1, name);
    return output
        .slice(output.indexOf("\n", start) + 1, output.indexOf(method ? "\n    }" : "\n}", start))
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
    through("take", "this.count");
    through("outside", "x[x_key]");
    through("lent", "x[x_key]");
    through("element", "xs[xs_key][i]");
});

test("a result that nobody uses is not read", () => {
    for (const [name, place] of [
        ["unused", "xs[xs_key][i]"],
        ["unusedField", "x.n"],
    ]) {
        const access = body(name).filter(line => line.includes(place));
        assert.equal(access.length, 1, name);
        assert.ok(access[0].startsWith(place + " = "), access[0]);
    }
});
