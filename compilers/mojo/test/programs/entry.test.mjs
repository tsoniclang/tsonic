import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { runMojo, scratch } from "../support/build.mjs";

const { limits } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));

function run(expected) {
    const text = `import { int32 } from "lang:numbers";
import { Error } from "lang:basics";

function twice(n: int32): int32 { return n + n; }

export function main(): void {
    if (twice(21) !== ${expected}) {
        throw new Error("answer");
    }
}
`;
    const input = api.createProject(true);
    api.limitSource(input, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    api.limitAnalysis(input, limits.depth, limits.work, limits.instances);
    api.limitEvaluation(input, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
    api.addModule(input, "app", "main", Buffer.from(text));
    api.nameModule(input, "main.ts", "main.ts", "main.ts");
    api.addRoot(input, "app", "main");
    const checked = api.checkSource(input);
    assert.ok(checked.program, JSON.stringify(checked.issue ?? checked.limit ?? checked.diagnostics));
    const { project, diagnostic } = api.emitMojo(checked.program, api.createOptions());
    assert.equal(diagnostic, null, diagnostic?.message);
    const folder = scratch("entry");
    for (const file of project.files) {
        const path = join(folder, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.text);
    }
    return runMojo(join(folder, "start.mojo"), ["-I", resolve("dist/mojo")]);
}

test("synchronous entry calls the program and reports an escaping error at its origin", () => {
    const ok = run(42);
    assert.equal(ok.code, 0, ok.errors);
    assert.equal(ok.out, "");
    assert.equal(ok.errors, "");
    const failed = run(41);
    assert.equal(failed.code, 1);
    assert.equal(failed.out, "");
    assert.match(failed.errors, /^Error: answer\n +at main\.ts:8:15\n$/);
});
