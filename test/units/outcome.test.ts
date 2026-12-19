import assert from "node:assert/strict";
import { test } from "node:test";
import { checkProject, type CompilerExtension } from "@tsoniclang/tsts";
import { sourceOutcome } from "../../dist/project/outcome.js";

function sessionFor(source: string, noCheck: boolean, extensions: readonly CompilerExtension[] = []) {
    const result = checkProject({
        includeBundledLibraries: true,
        useCaseSensitiveFileNames: true,
        currentDirectory: "/src",
        files: new Map([["/src/main.ts", source]]),
        rootFiles: ["main.ts"],
        compilerOptions: { strict: true, lib: ["es5"], noCheck },
        extensions,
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
    assert.equal(result.diagnostics.find(issue => issue.code === 2322)?.fileName, "/src/main.ts");
    assert.equal("program" in result, false);
});

test("the compiler's own extension diagnostics decide acceptance without a second check", () => {
    for (const category of ["warning", "error"] as const) {
        let visits = 0;
        const session = sessionFor("export const valid = 1;", false, [{
            identity: { id: "fixture", version: "1", diagnosticRange: { start: 9100000, end: 9100000 } },
            analyzeSource({ source, diagnostics }) {
                visits++;
                const node = source.getSourceFile("/src/main.ts");
                if (!node) assert.fail("Missing checked source");
                diagnostics.append({
                    extensionId: "fixture", extensionCode: "source", numericCode: 9100000,
                    message: "Selected source", nodeOrSpan: node, category,
                });
            },
        }]);
        const result = sourceOutcome(session);
        assert.equal(visits, 1);
        const diagnostics = session.program.extensionDiagnostics;
        assert.equal(diagnostics.length, 1);
        assert.equal(diagnostics[0]?.category, category);
        assert.ok(diagnostics[0]?.nodeOrSpan === session.program.getSourceFile("/src/main.ts"));
        if (category === "warning") {
            if (result.kind !== "accepted") assert.fail(result.kind);
            assert.ok(result.program === session.program);
        } else {
            if (result.kind !== "rejected") assert.fail(result.kind);
            assert.ok(result.extensionDiagnostics === diagnostics);
            assert.equal("program" in result, false);
        }
    }
});

test("a diagnostic-free noCheck session is not an accepted program", () => {
    const session = sessionFor("const invalid: string = 42;", true);
    assert.equal(session.program.diagnostics.length, 0);
    const result = sourceOutcome(session);
    assert.equal(result.kind, "checking-disabled");
    assert.equal("program" in result, false);
});
