import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareProject } from "../../dist/project/request.js";
import type { SourceProject } from "@tsonic/host";

const environment = {
    files: new Map([["/src/project.json", "{}"]]),
    currentDirectory: "/src",
    includeBundledLibraries: false,
    useCaseSensitiveFileNames: true,
};
const roots = { ...environment, mode: "roots", rootFiles: [], compilerOptions: {} } satisfies SourceProject;
const config = { ...environment, mode: "config", configFileName: "/src/project.json" } satisfies SourceProject;

test("root and config requests forward only their own compiler inputs", () => {
    const selectedLibraries = new Map([["lib.es5.d.ts", "/src/base.d.ts"]]);
    const prepared = prepareProject({ ...roots, selectedLibraries });
    if (prepared.kind !== "ready") assert.fail(prepared.field);
    assert.ok(prepared.options.files === roots.files);
    assert.ok(prepared.options.selectedLibraries === selectedLibraries);
    assert.ok(prepared.options.rootFiles === roots.rootFiles);
    assert.ok(prepared.options.compilerOptions === roots.compilerOptions);
    assert.equal("configFileName" in prepared.options, false);

    const configured = prepareProject(config);
    if (configured.kind !== "ready") assert.fail(configured.field);
    assert.equal(configured.options.configFileName, config.configFileName);
    assert.equal("rootFiles" in configured.options, false);
    assert.equal("compilerOptions" in configured.options, false);
});

test("a request cannot discover a project or enable compiler plugins", () => {
    const sparse: string[] = [];
    sparse.length = 1;
    assert.deepEqual(prepareProject({ ...roots, rootFiles: sparse }),
        { kind: "invalid-request", field: "rootFiles" });
    for (const configFileName of ["project.json", "/src/absent.json"]) {
        assert.deepEqual(prepareProject({ ...config, configFileName }),
            { kind: "invalid-request", field: "configFileName" });
    }
    assert.deepEqual(prepareProject({ ...roots, currentDirectory: "." }),
        { kind: "invalid-request", field: "currentDirectory" });
    const injected = { ...roots, extensionHostOptions: { extensions: [] } };
    assert.deepEqual(prepareProject(injected), { kind: "invalid-request", field: "extensions" });
    const plugin = { ...roots, extensions: [{ analyzeSource: () => assert.fail("untrusted callback") }] };
    assert.deepEqual(prepareProject(plugin), { kind: "invalid-request", field: "extensions" });
});
