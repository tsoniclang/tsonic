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
    // Those of the source of the language are in its lists, and each is exported there.
    compiler.push(/indexedName = "(\w+)"/.exec(all)[1]);
    const source = read("src/names/declarations/ast-source.ts");
    const names = [...source.matchAll(/appendRow\(names, "(\w+)"\)/g)].map(([, name]) => name);
    const exported = [...source.matchAll(/"(?:@reference )?export (?:declare )?(?:class|type|function) (\w+)/g)].map(([, name]) => name);
    names.push(...["astName", "quotedClass", "referenceName"].map(name => new RegExp(`${name} = "(\\w+)"`).exec(source)[1]));
    assert.deepEqual([...new Set(exported)].sort(), [...names].sort());
    compiler.push(...names);
    const alias = /taskAlias = "(\w+)"/.exec(core)[1];
    assert.equal(alias, "Promise");
    assert.ok(!compiler.includes(alias));
    compiler.push(alias);
    const section = read("spec/current/LANGUAGE.md").split("\n## ").find(part => part.startsWith("Names of the language\n"));
    const rows = section.split("\n").filter(line => /^\| (?!Kind|---)/.test(line)).map(line => line.split(" | ")[1].split(" with the members ")[0]);
    assert.ok(rows.some(row => row.includes("`Task` (also accepts `" + alias + "`)")));
    const listed = rows.flatMap(row => [...row.matchAll(/`(\w+)`/g)].map(found => found[1]));
    // The section explains `string` below the table.
    // `ast` is a mode of a parameter and a pair of functions, under one name.
    assert.deepEqual([...listed, "string"].sort(), [...new Set(compiler)].sort());
});
