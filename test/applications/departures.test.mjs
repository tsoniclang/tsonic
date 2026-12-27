import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../scripts/target.mjs";
import { prepared } from "../../scripts/project.mjs";
import { store } from "../project/build.mjs";

const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const { projectOf } = await import(new URL("read.mjs", cases));
const { calledCases } = await import(new URL("runner.mjs", cases));
const { compiler } = await import(new URL("current.mjs", cases));

let api, inputs;
before(async () => {
    api = await compileClient("src/index.ts", { contracts: target.contracts, hostRoots: ["src/index.ts"] });
    inputs = await calledCases();
});

async function emitted(name) {
    const example = inputs.find(row => row.name === name);
    const input = projectOf(example.content);
    const { program, outcome } = compiler(api, null).prepare(input);
    assert.ok(program, JSON.stringify(outcome));
    const [instance, module] = input.roots[0];
    const root = api.programModules(program).findIndex(row => row.instance === instance && row.module === module);
    const choices = api.createChoices();
    api.selectName(choices, root, "run");
    const request = prepared(api, program, choices);
    const { project, diagnostic, internal } = api.emitJavaScript(request, api.createOptions(false));
    assert.equal(internal, null);
    assert.equal(diagnostic, null);
    const path = await store(project);
    return (await import(path(project.exports[0].module))).run;
}

for (const name of ["sequence-direct", "sequence-inside"]) {
    test(name + " loses the pending owner on failed iterator close", async () => {
        const run = await emitted("failure/results/suspended-results:" + name);
        // Written finalizer, displaced result, then the replacement result.
        assert.equal(run(), 213);
    });
}

test("request rejection and close after break release the current item before the first owner", async () => {
    const run = await emitted("failure/releases/async-advance:request-after-transfer-and-close");
    assert.equal(await run(0), 219);
    for (const mode of [1, 2, 3]) assert.equal(await run(mode), 2319);
});
