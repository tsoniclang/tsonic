import assert from "node:assert/strict";
import { test } from "node:test";
import { checkProject } from "@tsoniclang/tsts";
import { sourceOutcome } from "../../dist/project/outcome.js";

function sessionFor(source: string, noCheck: boolean) {
    const result = checkProject({
        includeBundledLibraries: true,
        useCaseSensitiveFileNames: true,
        currentDirectory: "/src",
        files: new Map([["/src/main.ts", source]]),
        rootFiles: ["main.ts"],
        compilerOptions: { strict: true, lib: ["es5"], noCheck },
    });
    if (result.kind !== "program") assert.fail("Expected a program");
    return result;
}

test("acceptance borrows the single final program, including its AST and queries", () => {
    const session = sessionFor("const valid = true;", false);
    const checked = session.program;
    const result = sourceOutcome(session);
    if (result.kind !== "accepted") assert.fail(result.kind);
    assert.ok(result.program === checked);
});

test("rejection retains both original diagnostic collections and no program", () => {
    const session = sessionFor("const invalid: string = 42;", false);
    const checked = session.program;
    const result = sourceOutcome(session);
    if (result.kind !== "rejected") assert.fail(result.kind);
    assert.ok(result.diagnostics === checked.diagnostics);
    assert.ok(result.extensionDiagnostics === checked.extensionDiagnostics);
    assert.ok(result.diagnostics.some(issue => issue?.code === 2322));
    assert.equal("program" in result, false);
});

test("a diagnostic-free noCheck session is not an accepted program", () => {
    const session = sessionFor("const invalid: string = 42;", true);
    assert.equal(session.program.diagnostics.length, 0);
    const result = sourceOutcome(session);
    assert.equal(result.kind, "checking-disabled");
    assert.equal("program" in result, false);
});
