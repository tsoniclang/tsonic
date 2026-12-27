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
    return compiled(example.content);
}

async function compiled(content, guard) {
    const input = projectOf(content);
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
    if (guard !== undefined) {
        const code = project.files.map(row => row.text).join("\n");
        assert.equal(code.includes("guardInputs"), guard);
    }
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

test("dropping an unopened async generator ends its inputs in reverse order without entering it", async () => {
    const run = await compiled({ library: true, source: [
        "class Token {",
        "    log: Shared<Atomic<int32>>;",
        "    id: int32;",
        "    constructor(log: Shared<Atomic<int32>>, id: int32) { this.log = copy(log); this.id = id; }",
        "    @drop end(this: mut<Token>): void { this.log.value.store(this.log.value.load() * 10 + this.id); }",
        "}",
        "async function* rows(a: owned<Token>, b: owned<Token>): AsyncSequence<int32> {",
        "    a.log.value.store(9);",
        "    yield a.id + b.id;",
        "}",
        "export function run(): int32 {",
        "    const log = new Shared<Atomic<int32>>(new Atomic<int32>(0));",
        "    { const unopened = rows(new Token(log, 1), new Token(log, 2)); }",
        "    return log.value.load();",
        "}",
    ] }, true);
    assert.equal(run(), 21);
});

test("an async generator with no visible input end uses the native iterator", async () => {
    const run = await compiled({ library: true, source: [
        "async function* rows(n: owned<int32>): AsyncSequence<int32> { yield n; }",
        "export async function run(): Task<int32> { for await (const n of rows(42)) return n; return 0; }",
    ] }, false);
    assert.equal(await run(), 42);
});
