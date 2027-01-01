// The position cases of the language contract in one native application.
import assert from "node:assert/strict";
import test from "node:test";
import { accepted, runInstalledCases } from "./programs.mjs";

const rows = accepted("text/positions", "constants/values/positions");

test("positions are offsets that each text checks", async () => {
    assert.equal(rows.length, 35);
    await runInstalledCases("positions", rows, { autoImport: ["lang:all"] });
});
