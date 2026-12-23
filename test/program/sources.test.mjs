import assert from "node:assert/strict";
import { test } from "node:test";
import { frontend } from "../../bootstrap/project.mjs";
import { current } from "../cases/current.mjs";
import { limits } from "../cases/read.mjs";
import { contractOf } from "../projects/providers.mjs";

const instance = "@tsonic/host";

test("the compiler accepts its own sources, with the names of the language and without a module of them", async () => {
    const { files, spec } = await frontend(undefined, undefined, false);
    assert.equal(files.some(({ bytes }) => /from "tsonic\//.test(bytes.toString())), false);
    const modules = files.map(({ path, bytes, external }) =>
        ({ instance, module: path, logical: path, path, bytes, contract: external ? contractOf(instance, external) : null }));
    const project = { modules, roots: spec.roots.map(path => [instance, path]), library: true, maps: [], limits };
    const outcome = await current.check(project);
    assert.deepEqual(outcome.refused ?? outcome.invalid ?? outcome.limited ?? [], []);
    assert.ok(outcome.accepted.includes("checkSource"));
});
