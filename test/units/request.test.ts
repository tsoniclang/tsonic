import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSource, type SourceProject } from "@tsonic/host";
import { accepted, entry, environment, project } from "../e2e/project.ts";

test("roots and config choose only their own source inputs, not ambient files or output options", () => {
    const input = project("export {};");
    const configFileName = "/src/project.json";
    input.files.set(configFileName, JSON.stringify({ files: [] }));
    const config = { ...environment, mode: "config", configFileName, files: input.files } satisfies SourceProject;
    assert.equal(accepted(config).roots.length, 0);
    assert.equal(accepted(input).roots.length, 1);
    const invalid: readonly object[] = [
        { ...input, configFileName }, { ...config, rootFiles: [entry] },
        { ...input, rootFiles: ["./main.ts"] }, { ...input, useCaseSensitiveFileNames: false,
            files: new Map([[entry, "export {};"], [entry.toUpperCase(), "export {};"]]) },
    ];
    for (const replacement of invalid) {
        const outcome = checkSource({ ...input, ...replacement });
        assert.equal(outcome.kind, "invalid-request");
    }
});

test("a request cannot discover a project or enable compiler plugins", () => {
    const input = project("export {};");
    const extras: readonly object[] = [
        { compilerOptions: { noCheck: true } }, { extensionHostOptions: {} }, { target: "es2024" },
        { extensions: [] }, { noEmit: false }, { analyze: () => assert.fail("invoked") },
    ];
    for (const unwanted of extras) {
        const outcome = checkSource({ ...input, ...unwanted });
        if (outcome.kind !== "invalid-request") assert.fail("Accepted unexpected input");
        assert.equal(outcome.field, Object.keys(unwanted)[0]);
    }
    const nested = { ...input, environment: { ...input.environment, plugins: [] } };
    const outcome = checkSource(nested);
    assert.ok(outcome.kind === "invalid-request" && outcome.field === "environment.plugins");
});
