import assert from "node:assert/strict";
import { checkSource, type CheckedSource, type SourceProject } from "@tsonic/host";
import type { AstReader, Node } from "@tsoniclang/tsts";

export const entry = "/src/main.ts";
export const environment = {
    currentDirectory: "/src",
    useCaseSensitiveFileNames: true,
    environment: { bundle: "tsonic", libraries: ["es5"], conditions: [] },
} satisfies Pick<SourceProject, "currentDirectory" | "useCaseSensitiveFileNames" | "environment">;

export function project(source: string) {
    return {
        ...environment,
        mode: "roots",
        files: new Map([[entry, source]]),
        rootFiles: [entry],
    } satisfies SourceProject;
}

export function accepted(input: SourceProject): CheckedSource {
    const result = checkSource(input);
    if (result.kind === "accepted") return result.program;
    if (result.kind === "invalid-request") assert.fail(result.field);
    if (result.kind === "blocked") assert.fail(result.stop.requirement);
    assert.fail(result.diagnostics.map(issue => issue.code + ": " + issue.message).join("\n"));
}

export function rejected(input: SourceProject) {
    const result = checkSource(input);
    if (result.kind !== "rejected") assert.fail("Expected rejection, received " + result.kind);
    assert.equal("program" in result, false);
    return result.diagnostics;
}

export function descendants(ast: AstReader, root: Node) {
    const nodes: Node[] = [];
    const pending = [root];
    while (pending.length !== 0) {
        const current = pending.pop();
        if (!current) assert.fail("Missing child");
        nodes.push(current);
        const children: Node[] = [];
        ast.forEachChild(current, child => children.push(child));
        pending.push(...children.reverse());
    }
    return nodes;
}
