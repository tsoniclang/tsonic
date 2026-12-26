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
    const page = readFileSync(new URL("../../docs/work.md", import.meta.url), "utf8");
    const begin = page.indexOf("    class Entry {");
    const end = page.indexOf("\n\nIt has a loan", begin);
    assert.ok(begin > 0 && end > begin);
    return compile(page.slice(begin, end).replace(/^    /gm, "") + "\n", "src/main.ts");
}

export function assertFailure(result) {
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "Error: 14 is more than 10 at src/main.ts:19:26\n");
}
