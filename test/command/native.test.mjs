import { application } from "../support/project.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

function invoke(cwd, action, status) {
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [entry, action], { cwd, encoding: "utf8" });
    if (result.error) throw result.error;
    const report = result.stdout + result.stderr;
    assert.equal(result.status, status, report);
    return report;
}

test("a type-only import selects the provider value even with no visible fields", () => {
    const cwd = mkdtempSync(join(tmpdir(), "native opaque "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(join(cwd, "src/main.ts"), `import type { Stamp } from "./stamp";
function absent(): Stamp | null { return null; }
export function main(): void {
    const a: Stamp | null = absent();
    const entries: Stamp[] = [];
    if (entries.count !== 0 || a !== null) throw new Error("unexpected value");
}`);
    writeFileSync(join(cwd, "src/stamp.ts"), "export declare class Stamp implements ImplicitlyCopyable {}");
    writeFileSync(join(cwd, "src/stamp.rules.json"), JSON.stringify({ Stamp: { category: "value" } }));
    const supplier = body => writeFileSync(join(cwd, "src/stamp.cs"), `public static class stamp { ${body} }`);
    supplier("public readonly struct Stamp(long bits) { public long Read() => bits; }");
    invoke(cwd, "build", 0);
    const types = readFileSync(join(cwd,"out/csharp/generated/Types0.cs"),"utf8");
    assert.match(types, /global::stamp\.Stamp/);
    supplier("public struct Stamp { public string Name; }");
    assert.match(invoke(cwd, "check", 1), /stamp\.ts:1:.*CSHARP_LINK.*unmanaged struct/);
});
