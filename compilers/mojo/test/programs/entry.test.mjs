import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { runMojo, scratch } from "../support/build.mjs";

const { limits } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));

function twice(expected) {
    return `import { int32 } from "lang:numbers";
import { Error } from "lang:basics";

function twice(n: int32): int32 { return n + n; }

export function main(): void {
    if (twice(21) !== ${expected}) {
        throw new Error("answer");
    }
}
`;
}

function run(text) {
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
    const ok = run(twice(42));
    assert.equal(ok.code, 0, ok.errors);
    assert.equal(ok.out, "");
    assert.equal(ok.errors, "");
    const failed = run(twice(41));
    assert.equal(failed.code, 1);
    assert.equal(failed.out, "");
    assert.match(failed.errors, /^Error: answer\n +at main\.ts:8:15\n$/);
});

test("failure.host selects the active code and failure.claim marks the same error only once", () => {
    const failed = run(`import { int32, uint32 } from "lang:numbers";
import { Error } from "lang:basics";
import { attr, native } from "lang:attributes";

attr(native({ runtime: "failure.host", thread: "any", requires: "nothing", fails: true, ends: false, reenters: false }), {
    kind: native({ escapes: "no" }),
    code: native({ escapes: "no" }),
    message: native({ escapes: "no" }),
    place: native({ escapes: "no" }),
});
declare function raise(kind: uint32 | null, code: int32 | string | null, message: string, place: string): never;

attr(native({ runtime: "failure.claim", thread: "any", requires: "nothing", fails: false, reenters: false }), {
    error: native({ escapes: "no", writes: ["contents", "none"] }),
});
declare function claim(error: mut<Error>): boolean;

function offered(code: int32 | string | null): void {
    try {
        raise(0, code, "first", "inside");
    } catch (error) {
        if (error.message !== "first" || !claim(error) || claim(error)) {
            throw new Error("claim failed");
        }
    }
}

export function main(): void {
    offered(null);
    offered(0);
    offered("");
    raise(null, null, "last", "outside");
}
`);
    assert.equal(failed.code, 1);
    assert.equal(failed.out, "");
    assert.match(failed.errors, /^Error: last\n +at outside\n$/);
});
