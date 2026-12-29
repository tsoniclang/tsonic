import assert from "node:assert/strict";
import { before, test } from "node:test";
import { generate } from "../bodies.mjs";
import { start } from "../check.mjs";
import { repaired, several } from "../compare.mjs";

before(start);

test("random bodies have the findings that real owners give", () => {
    const seen = several(1, 3000, seed => generate(seed));
    for (const code of ["FIELD01", "FIELD03", "FIELD05", "FINISH02", "LOCAL01", "MOVE02"]) {
        assert.ok(seen[code] > 50, JSON.stringify(seen));
    }
});

test("accepted random bodies release each owner once and in order", () => {
    const seen = several(1, 3000, seed => repaired(generate(seed, true)));
    assert.ok(
        seen.accepted > 2000 && seen.flags > 1000 && seen.conditions > 50 && seen.choices > 100,
        JSON.stringify(seen),
    );
});
