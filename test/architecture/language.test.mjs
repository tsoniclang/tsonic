import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "../..");
const read = path => readFileSync(join(root, path), "utf8");

test("the specification lists every name of the language, and no other", () => {
    const core = read("src/names/declarations/core.ts"), all = core + read("src/names/declarations/standard.ts") + read("src/names/declarations/language.ts");
    const spellings = new Map([...all.matchAll(/if \(\w+\.same\((\w+)\)\) return new (?:NumericSpelling|LibraryInfo)\("(\w+)"/g)]
        .map(([, name, spelling]) => [name, spelling]));
    const compiler = [...core.matchAll(/this\.declare\((\w+), "[^"]*"\);/g)].map(([, constant]) =>
        spellings.get(constant) ?? new RegExp(`const ${constant} = new \\w+\\("(\\w+)"`).exec(all)?.[1] ?? assert.fail(constant));
    const language = read("src/names/declarations/language.ts");
    const functions = [...language.matchAll(/export declare function (\w+)/g)].map(([, name]) => name);
    const ast = /astName = "(\w+)"/.exec(language)[1];
    assert.deepEqual(functions, [ast, ast]);
    compiler.push(ast);
    assert.ok(compiler.includes("Task"));
    assert.ok(!compiler.includes("Promise"));
    const section = read("spec/current/LANGUAGE.md").split("\n## ").find(part => part.startsWith("Names of the language\n"));
    const rows = section.split("\n").filter(line => /^\| (?!Kind|---)/.test(line)).map(line => line.split(" | ")[1].split(" with the members ")[0]);
    const listed = rows.flatMap(row => [...row.matchAll(/`(\w+)`/g)].map(found => found[1]));
    // The section explains `string` below the table.
    // `ast` is a mode of a parameter and a pair of functions, under one name.
    assert.deepEqual([...listed, "string"].sort(), [...new Set(compiler)].sort());
});
