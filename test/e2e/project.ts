import assert from "node:assert/strict";
import { checkSource, type CheckedSource, type SourceProject } from "@tsonic/host";

export const entry = "/src/main.ts";
export const environment = {
    currentDirectory: "/src",
    useCaseSensitiveFileNames: true,
    includeBundledLibraries: true,
};

export const options = {
    strict: true,
    target: "es2022",
    module: "esnext",
    moduleResolution: "bundler",
    lib: ["es5"],
};

export function project(source: string) {
    return {
        ...environment,
        mode: "roots",
        files: new Map([[entry, source]]),
        rootFiles: [entry],
        compilerOptions: options,
    } satisfies SourceProject;
}

export function accepted(input: SourceProject): CheckedSource {
    const result = checkSource(input);
    if (result.kind === "accepted") return result.program;
    if (result.kind === "invalid-request") assert.fail(result.field);
    assert.fail(result.kind + ": " + result.diagnostics.map(issue => issue?.code).join(","));
}

export function rejected(input: SourceProject) {
    const result = checkSource(input);
    if (result.kind !== "rejected") assert.fail("Expected rejection, received " + result.kind);
    assert.equal("program" in result, false);
    return result.diagnostics.map(issue => {
        if (!issue) assert.fail("Missing diagnostic");
        return issue;
    });
}
