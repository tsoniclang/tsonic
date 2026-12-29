import * as host from "@tsonic/host";
import assert from "node:assert/strict";
import { test } from "node:test";
import { portable } from "../../../bootstrap/project.mjs";
import { build, outcomeOf } from "../../cases/current.mjs";
import { limits } from "../../cases/read.mjs";
import { formats } from "../../../bootstrap/target-sources.mjs";

const instance = "@tsonic/host";

test("portable platform text is the complete input, including target formatting", async () => {
    const { files, spec } = await portable();
    for (const row of [...spec.modules, formats()]) {
        assert.deepEqual(Object.keys(row).sort(), ["source", "text"]);
        assert.match(row.text, /attr\(native\(/);
        assert.equal(row.text.match(/^attr\(native\(/gm).length, row.text.match(/^export declare function /gm).length);
    }
    for (const row of spec.modules) {
        assert.equal(files.find(file => file.path === row.source).bytes.toString(), row.text);
    }
    assert.doesNotMatch(formats(true).text, /attr\(/);
});

// The sources with the names of the language as a project. `edit` changes the text of a file.
async function own(edit = (path, text) => text) {
    const { files, spec } = await portable();
    assert.equal(
        files.some(({ bytes }) => /from "tsonic\//.test(bytes.toString())),
        false,
    );
    for (const file of files) {
        file.bytes = Buffer.from(edit(file.path, file.bytes.toString()));
    }
    const modules = files.map(({ path, bytes }) => ({ instance, module: path, logical: path, path, bytes }));
    const project = {
        modules,
        roots: spec.roots.map(path => [instance, path]),
        library: true,
        maps: [],
        limits,
        ambients: ["lang:defaults", "lang:classes", "lang:capabilities"].map(specifier => ({
            instance,
            specifier,
            path: "tsonic.json",
            start: 0,
            end: 1,
        })),
    };
    return { roots: spec.roots, result: host.checkSource(build(host, project)) };
}

test("the compiler accepts its own sources, with the names of the language and without a module of them", async () => {
    const { roots, result } = await own(),
        outcome = outcomeOf(host, result);
    assert.deepEqual(outcome.refused ?? outcome.invalid ?? outcome.limited ?? [], []);
    const modules = host.programModules(result.program),
        entries = host.programEntries(result.program);
    assert.deepEqual(modules.map(row => [row.instance, row.module]).sort(), roots.map(path => [instance, path]).sort());
    for (const { root, name } of entries) {
        assert.ok(root < modules.length, name);
    }
    const names = new Set(entries.map(row => row.name));
    assert.ok(names.has("checkSource") && names.has("fits"));
});

test("one changed expression in its sources is refused at its place, and nothing else", async () => {
    const line = "return start <= length && width <= length - start;";
    let start = null;
    const { result } = await own((path, text) => {
        if (path !== "base/order/range.ts") {
            return text;
        }
        assert.equal(text.split(line).length, 2);
        start = text.indexOf(line) + "return ".length;
        return text.replace(line, "return width;");
    });
    assert.notEqual(start, null);
    assert.deepEqual(
        outcomeOf(host, result).refused.map(row => [row.code, row.module, row.start, row.end]),
        [["BODY02", [instance, "base/order/range.ts"], start, start + "width".length]],
    );
});
