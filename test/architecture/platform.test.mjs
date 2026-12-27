import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { digest, pin } from "../../bootstrap/archive.mjs";
import { formats, targetInputs, targetSources } from "../../bootstrap/build.mjs";
import { catalog } from "../../bootstrap/catalog.mjs";
import { declarations } from "../../bootstrap/declarations.mjs";
import { host } from "./inventory.ts";

// Both forms come from one list. They differ in where the names of the language come from, and in nothing else.
test("the declarations for the released compiler and for the new one say the same", async () => {
    const platform = await catalog();
    const seed = declarations(platform), next = declarations(platform, false);
    assert.equal(digest(JSON.stringify(seed)), pin.frontendContracts);
    assert.deepEqual(next.map(module => module.source), host);
    assert.deepEqual(next.map(module => module.source), seed.map(module => module.source));
    for (const [index, module] of next.entries()) {
        const old = seed[index];
        assert.equal(module.text.includes('"tsonic/'), false, module.source);
        assert.equal(module.revision, old.revision);
        const own = text => text.replace(/^import [^\n]* from "tsonic\/core";\n/gm, "").replaceAll(/ from "tsonic\/(core|resources)"/g, "");
        assert.equal(module.text, own(old.text), module.source);
        assert.equal(module.operations.length, module.text.split("export declare function ").length - 1, module.source);
        for (const [at, operation] of module.operations.entries()) {
            const before = old.operations[at];
            const line = (text, start) => text.slice(start, text.indexOf("\n", start));
            assert.match(line(module.text, operation.start), /^export declare function /);
            assert.equal(line(module.text, operation.start), line(old.text, before.start));
            assert.deepEqual({ ...operation, start: 0 }, { ...before, start: 0 });
        }
    }
});

test("target format operations use the offsets of the selected header", () => {
    for (const seed of [true, false]) {
        const { text, rules } = formats(seed);
        assert.equal(text.startsWith("import "), seed);
        const [format] = targetInputs(".", seed).contracts;
        assert.equal(format.text, text);
        assert.deepEqual(Object.keys(rules), ["concat", "decimal", "binaryDigits", "integerDigits"]);
        assert.equal(format.operations.length, 4);
        for (const [i, name] of Object.keys(rules).entries()) {
            assert.equal(format.operations[i].start, text.indexOf("export declare function " + name + "("));
            assert.equal(format.operations[i].parameters.length, rules[name].inputs.length);
        }
    }
});

test("the seed includes the format declaration in path order and maps each frontend import once", async () => {
    await mkdir(".temp", { recursive: true });
    const root = await mkdtemp(".temp/target-sources-");
    await mkdir(join(root, "src", "writer"), { recursive: true });
    const first = 'import { Collection } from "@project/collection";\nimport type { Id } from "@base/identity/id";\n';
    const last = 'import type { Id } from "@base/identity/id";\nimport { local } from "./local.js";\n';
    await writeFile(join(root, "src", "writer", "out.ts"), last);
    await writeFile(join(root, "src", "writer", "local.ts"), "export const local = 1;");
    await writeFile(join(root, "src", "entry.ts"), first);
    await writeFile(join(root, "src", "notes.txt"), "not a source file");

    const files = [], mappings = [];
    await targetSources(root, (path, bytes, external) => files.push([path, bytes.toString(), external]),
        (specifier, path) => mappings.push([specifier, path]));
    const format = formats();
    assert.deepEqual(files, [
        ["src/entry.ts", first, null],
        ["src/platform/format.ts", format.text, format],
        ["src/writer/local.ts", "export const local = 1;", null],
        ["src/writer/out.ts", last, null],
    ]);
    assert.deepEqual(mappings.toSorted(), [
        ["@base/identity/id", "base/identity/id.ts"],
        ["@project/collection", "project/collection.ts"],
    ]);

    await mkdir(join(root, "src", "platform"));
    await writeFile(join(root, "src", "platform", "format.ts"), "");
    await assert.rejects(targetSources(root, assert.fail, assert.fail), /Duplicate format declaration/);
});
