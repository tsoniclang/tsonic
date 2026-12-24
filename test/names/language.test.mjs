import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "../..");
const read = path => readFileSync(join(root, path), "utf8");

test("the specification lists every name of the language, and no other", () => {
    const core = read("src/names/core.ts"), all = core + read("src/names/standard.ts") + read("src/names/language.ts");
    const compiler = [...core.matchAll(/this\.declare\((\w+)\);/g)].map(([, constant]) =>
        new RegExp(`const ${constant} = new \\w+\\("(\\w+)"`).exec(all)?.[1] ?? assert.fail(constant));
    compiler.push(/indexedName = "(\w+)"/.exec(all)[1]);
    const section = read("spec/current/LANGUAGE.md").split("\n## ").find(part => part.startsWith("Names of the language\n"));
    const rows = section.split("\n").filter(line => /^\| (?!Kind|---)/.test(line)).map(line => line.split(" | ")[1].split(" with the members ")[0]);
    const listed = rows.flatMap(row => [...row.matchAll(/`(\w+)`/g)].map(found => found[1]));
    // The section explains `string` below the table.
    assert.deepEqual([...listed, "string"].sort(), compiler.sort());
});
