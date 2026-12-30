import { examples } from "../../support/run-text.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../../build/target.mjs";
import { store } from "../../support/build.mjs";
import { main } from "./sources.mjs";

const examplesOf = await examples("functions/control/program-exits");
const conditional = examplesOf["short-circuit"].source;

let api;

before(async () => {
    api = await compileClient("test/programs/applications/source.ts", {
        contracts: target.contracts,
        roots: ["src/index.ts"],
    });
});

async function emit(text, { application = false, dependency = null } = {}) {
    const source = dependency === null ? null : Buffer.from(dependency);
    const checked = api.check(Buffer.from(text), source, application);
    assert.deepEqual([checked.issue, checked.limit, checked.diagnostics], [null, null, []]);
    assert.ok(checked.assembly);
    const options = api.createOptions(false);
    const choices = api.createChoices();
    if (!application) {
        api.selectName(choices, 0, "run");
    }
    const { request, issue } = api.prepareJavaScript(checked.assembly, choices);
    assert.equal(issue, null);
    const emission = api.emitJavaScript(request, options);
    assert.equal(emission.diagnostic, null);
    const project = emission.project;
    const path = await store(project);
    return { project, path };
}

async function library(text, dependency = null) {
    const { project, path } = await emit(text, { dependency });
    assert.deepEqual(
        project.exports.map(entry => entry.name),
        ["run"],
    );
    assert.equal(project.launcher, null);
    const { run } = await import(path(project.exports[0].module));
    return { run, project };
}

test("ordinary loops, arithmetic and recursive functions require no runtime", async () => {
    for (const name of ["literal-product", "sum", "fibonacci", "loop"]) {
        const { project } = await library(examplesOf[name].source);
        assert.equal(project.files.length, 1);
        assert.deepEqual(project.runtime, []);
    }
});

test("an imported function leaves only its two modules", async () => {
    const { source, other } = examplesOf["passed-to-import"];
    const { project } = await library(source, other);
    assert.equal(project.files.length, 2);
    assert.deepEqual(project.runtime, []);
});

test("short circuit skips a failing expression and the taken path reports its source", async () => {
    const { run, project } = await library(conditional);
    assert.deepEqual(project.runtime, ["fault.mjs"]);
    assert.equal(run(false), "ok");
    const start = conditional.indexOf("1 / 0");
    assert.throws(() => run(true), {
        name: "Error",
        category: "ZeroDivisor",
        packageInstance: "app",
        source: "entry.ts",
        start,
        end: start + 5,
    });
});

test("an application enters main through the emitted launcher", async () => {
    const { project, path } = await emit(main, { application: true });
    assert.ok(project.launcher);
    assert.ok(project.files.some(file => file.path === project.launcher));
    const output = execFileSync(process.execPath, [fileURLToPath(path(project.launcher))], { timeout: 5000 });
    assert.equal(output.length, 0);
});
