import { examples } from "../../support/run-text.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, exercise, text } from "../../support/project.mjs";

const program = (await examples("slices/parts-and-splits"))["slice-view-and-parts"].source;

test("a slice is a view on an array or a list, and a part of a slice too", () => {
    const names = ["whole", "parts", "open", "inner", "filled", "lent", "bytes", "items", "joined", "decoded"],
        output = compile({ "main.ts": program }, { names });
    exercise(
        output,
        `
        for (const call of [() => api.parts(1, 5), () => api.parts(5, 5), () => api.open(5)]) assert.throws(call, error => error.category === "Bounds");
        assert.throws(() => api.parts(3, 1), error => error.category === "Order");
    `,
    );
    // No element is copied for a part.
    assert.doesNotMatch(text(output, output.manifest.exports[0].module), /\.slice\(|subarray|\.\.\./);
});

const splits = (await examples("slices/parts-and-splits"))["split-slices"].source;

test("a split makes two slices of one storage", () => {
    const names = ["array", "list", "inner", "bytes", "items", "once", "halves", "known"],
        output = compile({ "main.ts": splits }, { names });
    exercise(
        output,
        `
        assert.throws(() => api.array(5), error => error.category === "Bounds");
    `,
    );
    const written = text(output, output.manifest.exports[0].module);
    assert.doesNotMatch(written, /\.slice\(|subarray|\.\.\./);
    // A position that is inside for certain has no check, and a half without a name is not made.
    const known = /function known\([^]*?\n}/.exec(written)[0],
        halves = /function halves\([^]*?\n}/.exec(written)[0];
    assert.doesNotMatch(known, /checkPart/);
    assert.equal(halves.match(/data:/g).length, 2);
});
