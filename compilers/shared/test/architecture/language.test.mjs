import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "../..");
const read = path => readFileSync(join(root, path), "utf8");

function languageNames() {
    const section = read("../../docs/language/LANGUAGE.md")
        .split("\n## ")
        .find(part => part.startsWith("Names of the language\n"));
    const rows = section.split("| Kind and home module | Canonical spelling and meaning |\n")[1].split("\n\n")[0];
    return rows
        .split("\n")
        .slice(1)
        .flatMap(line => {
            const [, home, names] = line.split("|");
            const module = /`(lang:[\w-]+)`/.exec(home)?.[1];
            assert.ok(module, line);
            const entries = [...names.matchAll(/`(\w+)`/g)];
            assert.ok(entries.length, line);
            return entries.map(([, name]) => [name, module]);
        });
}

function catalog() {
    const core = read("src/names/declarations/core.ts");
    const standard = read("src/names/declarations/standard.ts");
    const names = new Map();
    for (const [, key, name] of standard.matchAll(
        /if \(\w+\.same\((\w+)\)\) return new (?:NumericSpelling|LibraryInfo)\("(\w+)"/g,
    )) {
        names.set(key, name);
    }
    for (const [, key, name] of (core + standard).matchAll(/const (\w+) = new \w+\("(\w+)"/g)) {
        names.set(key, name);
    }
    const rows = [];
    for (const call of core.matchAll(/this\.declare\(([^;]*)\);/g)) {
        const [, key, home] = /^(\w+), "(lang:[\w-]+)"$/.exec(call[1]) ?? [];
        assert.ok(key && names.has(key), call[0]);
        rows.push([names.get(key), home]);
    }
    // Both overloads share the name and home module of the parameter qualifier.
    const language = read("src/names/declarations/language.ts");
    const ast = /astName = "(\w+)"/.exec(language)[1];
    const functions = [...language.matchAll(/export declare function (\w+)/g)].map(([, name]) => name);
    assert.deepEqual(functions, [ast, ast]);
    const home = /included\(specifier, "(lang:[\w-]+)", astName\)/.exec(language)[1];
    assert.deepEqual(
        rows.filter(([name]) => name === ast),
        [[ast, home]],
    );
    return rows;
}

test("the language and compiler agree on every spelling and home module in both directions", () => {
    const expected = languageNames(),
        declared = catalog();
    for (const rows of [expected, declared]) {
        const names = rows.map(([name]) => name);
        assert.equal(new Set(names).size, names.length, "duplicate language name");
        assert.ok(names.includes("Task") && !names.includes("Promise"));
    }
    assert.deepEqual(declared.sort(), expected.sort());
});
