import assert from "node:assert/strict";
import { before, test } from "node:test";
import { generate } from "../bodies.mjs";
import { start } from "../check.mjs";
import { repaired, several } from "../compare.mjs";

before(start);

test("random bodies with suspensions have the findings that real owners give", () => {
    const seen = several(1, 1500, seed => {
        const body = generate(seed, seed % 4 < 2, seed % 2 === 0, true);
        // CLOSE01 comes only where nothing else is found.
        return seed % 4 >= 2 ? body : repaired(body, text => !text.startsWith("CLOSE01"));
    });
    for (const code of ["CLOSE01", "FINISH02", "LOCAL01", "MOVE02"]) {
        assert.ok(seen[code] > 50, JSON.stringify(seen));
    }
});

test("accepted random bodies with suspensions keep what is needed and release it at each of them", () => {
    const seen = several(1, 1500, seed => repaired(generate(seed, true, seed % 2 === 0, true)));
    assert.ok(seen.accepted > 1000 && seen.suspensions > 2000 && seen.living > 4000, JSON.stringify(seen));
});
