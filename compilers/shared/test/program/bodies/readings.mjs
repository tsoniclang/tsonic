import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { compileClient } from "../build.mjs";
import { account } from "./account.mjs";
import { nested } from "./damage.mjs";
import { bodyText } from "./text.mjs";

export const clientRoots = [
    "src/index.ts",
    "test/program/bodies/read.tsonic.ts",
    "test/program/bodies/phase.tsonic.ts",
    "test/program/bodies/traversal.tsonic.ts",
    "test/program/bodies/variants.tsonic.ts",
];

export function compileBodyClient() {
    return compileClient("test/program/bodies/coverage.tsonic.ts", { roots: clientRoots });
}

function selection(api, content, entry) {
    const project = projectOf({ ...content, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly);
    return api.textSelection(result.assembly, entry);
}

export function accountReadings(api) {
    assert.equal(account.trimEnd().split("\n").length, 44);
    const selected = selection(api, { library: false, source: account }, null);
    const texts = new Map();
    for (const name of ["sum", "longest"]) {
        const body = api.textBody(selected, name, null);
        const answer = api.delivery(body);
        assert.equal(answer.protocol, "elements", name);
        assert.equal(answer.unchanged, true, name);
        assert.equal(answer.access, "lend", name);
        texts.set(name, bodyText(api, body));
    }
    return texts;
}

export function nestedReading(api) {
    const selected = selection(api, { library: true, boundary: true, source: nested }, "run");
    return bodyText(api, api.textBody(selected, "run", null));
}

// The library host supplies the actual broker module and its native contracts.
// Require shutdown as a root so an unrelated method called retire cannot pass.
export function brokerReading(api, assembly) {
    const selected = api.textSelection(assembly, "shutdown");
    return bodyText(api, api.textBody(selected, "retire", "executor/broker.ts"));
}

export async function compareTexts(readings, folder) {
    for (const [name, text] of readings) {
        const expected = await readFile(new URL(name + ".txt", folder), "utf8");
        assert.equal(text, expected, name);
    }
}
