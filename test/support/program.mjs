import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceProject } from "./adapter.mjs";
import * as api from "@tsonic/rust";
import { application } from "./build.mjs";

export function compile(text, path = "main.ts") {
    const source = sourceProject(true);
    api.addModule(source, "project", path, Buffer.from(text));
    api.addRoot(source, "project", path);
    const checked = api.checkSource(source);
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const result = api.emitRust(checked.program, api.createOptions());
    assert.equal(result.diagnostic, null, JSON.stringify(result.diagnostic));
    return application(result.project);
}

// Use the text of the worked example so line and column remain part of the contract.
export function example() {
    return compile(readFileSync(new URL("../programs/entry.ts", import.meta.url), "utf8"), "src/main.ts");
}

export function assertFailure(result) {
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "Error: 14 is more than 10\n    at src/main.ts:19:26\n");
}
