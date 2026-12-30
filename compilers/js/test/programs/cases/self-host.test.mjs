import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { compile, loadCompiler } from "@tsonic/host/build";
import * as self from "@tsonic/javascript";
import { target } from "../../../build/target.mjs";

const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const { compiler } = await import(new URL("current.mjs", cases));
const { readCases, projectOf } = await import(new URL("read.mjs", cases));
const { compare } = await import(new URL("comparison/compare.mjs", cases));

test("self-hosted and bootstrap compilers give the same diagnostics for every refused case", async t => {
    // An installed host may be from an earlier revision. Build the same sources both ways.
    const root = await mkdtemp(resolve(".temp/reference-"));
    const directory = join(root, "compiler");
    await compile(directory, root, target);
    const ordinary = compiler(await loadCompiler(directory), null);
    const current = compiler(self, null);
    let count = 0;
    for (const { name, content } of await readCases()) {
        if (content.refused === undefined) {
            continue;
        }
        const project = projectOf(content);
        const expected = ordinary.check(project);
        const actual = current.check(project);
        assert.deepEqual(actual, expected, name);
        assert.deepEqual(compare(project, content, actual), [], name);
        count++;
    }
    assert.ok(count > 0);
    t.diagnostic(count + " refused, invalid or limited cases");
});
