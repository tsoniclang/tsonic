import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collect } from "../programs/applications/packages.mjs";
import { emitClient, emitUniform } from "./boundary/frame.mjs";
import { caseApi, sourceProject } from "./adapter.mjs";
import * as api from "@tsonic/rust";
import { application, buildAuthored, execute } from "./build.mjs";

export function compile(text, path = "main.ts") {
    const source = sourceProject(true);
    api.addModule(source, "project", path, Buffer.from(text));
    api.addRoot(source, "project", path);
    const checked = api.checkSource(source);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const result = emitClient(checked.assembly, api.createOptions());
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
    assert.equal(result.stderr, "Error: 14 is more than 10\n    at src/main.ts:23:15\n");
}

const contract = `import { print as writeLine } from "./print.rs";
import { attr, native } from "lang:attributes";
attr(native({ binds: writeLine, thread: "program", requires: "nothing", fails: false, reenters: false }));
`;
const native = readFileSync(new URL("../programs/applications/print.rs", import.meta.url), "utf8");

function check(files, options, slash) {
    const project = api.createProject(true);
    api.limitSource(project, 4096, 64 * 1024 * 1024, 4_000_000, 100);
    api.limitAnalysis(project, 512, 500_000_000, 100_000);
    api.limitEvaluation(project, 10_000_000, 256, 32 * 1024 * 1024);
    if (slash) {
        api.useSlash(
            project,
            "app",
            "common:pattern",
            "literal",
            "cfg/tsonic.json",
            api.settingsSpan(11, 25),
            api.settingsSpan(35, 42),
        );
    }
    api.nativeEnding(project, ".rs");
    for (const [name, source] of Object.entries(files)) {
        const text = name === "console.ts" ? contract + source : source;
        api.addModule(project, "app", name, Buffer.from(text));
    }
    api.addRoot(project, "app", "main.ts");
    caseApi.installCaseDriver(project);
    collect(project, options);
    api.mapModule(project, "app", "./print.rs", "native", "print.rs");
    api.describeModule(project, "native", "print.rs", "print.rs", native);
    api.declareBinding(project, "console#print", null, "print", "function", 1);
    const checked = api.checkSource(project);
    assert.equal(checked.issue, null);
    assert.equal(checked.limit, null);
    assert.deepEqual(checked.diagnostics, []);
    assert.ok(checked.assembly);
    return { assembly: checked.assembly };
}

export function runProgram(files, args, slash = false, inspect) {
    const options = api.createOptions();
    const { assembly } = check(files, options, slash);
    api.linkFunction(options, "console#print", "native::print");
    api.linkValue(options, "str");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = emitUniform(assembly, options);
    assert.equal(diagnostic, null);
    inspect?.(project.files);
    const sources = project.files.map(file =>
        file.path === "main.rs" ? { ...file, text: file.text + "\nmod native;\n" } : file,
    );
    sources.push({ path: "native.rs", text: native });
    const folder = application({ ...project, files: sources });
    const child = execute(folder, buildAuthored(folder, sources), args);
    return { code: child.status, output: child.stdout, errors: child.stderr };
}
