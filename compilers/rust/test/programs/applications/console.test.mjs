import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as api from "@tsonic/rust";
import { application, build, execute } from "../../support/build.mjs";
import { runApplication } from "../../../../../tests/programs/applications/run.mjs";

const contract = `import { print as writeLine } from "./print.rs";
import { attr, native } from "lang:attributes";
attr(native({ binds: writeLine, thread: "program", requires: "nothing", fails: false, reenters: false }));
`;
const native = readFileSync(new URL("./print.rs", import.meta.url), "utf8");

function check(files) {
    const project = api.createProject(true);
    api.limitSource(project, 4096, 64 * 1024 * 1024, 4_000_000, 100);
    api.limitAnalysis(project, 512, 500_000_000, 100_000);
    api.limitEvaluation(project, 10_000_000, 256, 32 * 1024 * 1024);
    api.nativeEnding(project, ".rs");
    for (const [name, source] of Object.entries(files)) {
        const text = name === "console.ts" ? contract + source : source;
        api.addModule(project, "app", name, Buffer.from(text));
    }
    api.addRoot(project, "app", "main.ts");
    api.mapModule(project, "app", "./print.rs", "native", "print.rs");
    api.describeModule(project, "native", "print.rs", "print.rs", native);
    api.declareBinding(project, "console#print", null, "print", "function", 1);
    const checked = api.checkSource(project);
    assert.equal(checked.issue, null);
    assert.equal(checked.limit, null);
    assert.deepEqual(checked.diagnostics, []);
    assert.ok(checked.program);
    return checked.program;
}

function runProgram(files, args) {
    const program = check(files);
    const options = api.createOptions();
    api.linkFunction(options, "console#print", "native::print");
    api.linkValue(options, "str");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = api.emitRust(program, options);
    assert.equal(diagnostic, null);
    const sources = project.files.map(file =>
        file.path === "main.rs" ? { ...file, text: file.text + "\nmod native;\n" } : file,
    );
    sources.push({ path: "native.rs", text: native });
    const folder = application({ ...project, files: sources });
    const child = execute(folder, build(folder, false), args);
    return { code: child.status, output: child.stdout, errors: child.stderr };
}

for (const name of ["holes", "nulls", "primes", "foreign"]) {
    test(name, () => runApplication(name, runProgram));
}
