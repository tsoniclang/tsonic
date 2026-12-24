import assert from "node:assert/strict";
import { test } from "node:test";
import { frontend } from "../../bootstrap/project.mjs";
import { current } from "../cases/current.mjs";
import { limits } from "../cases/read.mjs";
import { namesOf } from "../../bootstrap/statements.mjs";

const instance = "@tsonic/host";

// The sources with the names of the language. `edit` changes the text of a file.
async function checked(edit) {
    const { files, spec } = await frontend(undefined, undefined, false);
    assert.equal(files.some(({ bytes }) => /from "tsonic\//.test(bytes.toString())), false);
    for (const file of files) file.bytes = Buffer.from(edit(file.path, file.bytes.toString()));
    const modules = files.map(({ path, bytes, external }) =>
        ({ instance, module: path, logical: path, path, bytes, ...external ? namesOf(external) : {} }));
    const project = { modules, roots: spec.roots.map(path => [instance, path]), library: true, maps: [], limits };
    return current.check(project);
}

test("the compiler accepts its own sources, with the names of the language and without a module of them", async () => {
    const outcome = await checked((path, text) => text);
    assert.deepEqual(outcome.refused ?? outcome.invalid ?? outcome.limited ?? [], []);
    assert.ok(outcome.accepted.includes("checkSource"));
});

test("one changed expression in its sources is refused at its place, and nothing else", async () => {
    const line = "return start <= length && width <= length - start;";
    const { refused } = await checked((path, text) => {
        if (path !== "base/range.ts") return text;
        assert.equal(text.split(line).length, 2);
        return text.replace(line, "return width;");
    });
    assert.deepEqual(refused.map(({ code, module, start, end }) => [code, module, end - start]), [["BODY02", [instance, "base/range.ts"], "width".length]]);
});
