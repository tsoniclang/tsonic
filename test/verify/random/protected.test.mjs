import assert from "node:assert/strict";
import { before, test } from "node:test";
import { generate } from "../bodies.mjs";
import { start } from "../check.mjs";
import { repaired, several } from "../compare.mjs";

before(start);

test("random bodies with protected regions have the findings that real owners give", () => {
    const seen = several(1, 4000, seed => generate(seed, false, true));
    for (const code of ["FIELD01", "FINISH02", "LOCAL01", "MOVE02"]) assert.ok(seen[code] > 50, JSON.stringify(seen));
});

test("accepted random bodies with protected regions release each owner once and in order", () => {
    const seen = several(1, 4000, seed => repaired(generate(seed, true, true)));
    assert.ok(seen.accepted > 2000 && seen.flags > 1000 && seen.conditions > 50 && seen.choices > 100, JSON.stringify(seen));
});
