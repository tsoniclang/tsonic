import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";
import { nameRows } from "../../scripts/letters.mjs";
import { unicode } from "../../scripts/unicode.mjs";
import { identifierPart, identifierStart } from "../owners/client.mjs";

test("a name has the letters of the pinned TypeScript, whatever Node has", async () => {
    for (let code = 0; code < 0x110000; code += 1) {
        if (code >= 0xd800 && code <= 0xdfff) {
            continue;
        }
        if (identifierStart(code) !== ts.isIdentifierStart(code, ts.ScriptTarget.ESNext)) {
            assert.fail("begins " + code.toString(16));
        }
        if (identifierPart(code) !== ts.isIdentifierPart(code, ts.ScriptTarget.ESNext)) {
            assert.fail("goes on " + code.toString(16));
        }
    }
    // Ᲊ is new in Unicode 16.0.
    assert.deepEqual([identifierStart(0xe9), identifierStart(0x1c89)], [true, false]);
    assert.equal(await readFile(new URL("../../src/syntax/tokens/name-rows.ts", import.meta.url), "utf8"), nameRows());
});

const data = unicode();
const count = ranges => ranges.reduce((sum, [first, last]) => sum + last - first + 1, 0);
const all = 0x110000 - 0x800;

test("each character has one category, and at most one script", () => {
    const sizes = (names, list) => list.split(" ").reduce((sum, name) => sum + count(data.sets[names.get(name)]), 0);
    assert.equal(
        sizes(
            data.categories,
            "Cc Cf Cn Co Cs Ll Lm Lo Lt Lu Mc Me Mn Nd Nl No Pc Pd Pe Pf Pi Po Ps Sc Sk Sm So Zl Zp Zs",
        ),
        all,
    );
    // Scripts that are newer than the names have no set.
    const ranges = [...new Set(data.scripts.values())]
        .flatMap(set => data.sets[set])
        .sort(([left], [right]) => left - right);
    ranges.forEach(([first], index) => assert.ok(index === 0 || first > ranges[index - 1][1]));
    assert.deepEqual(data.sets[data.categories.get("Cs")], []);
    for (const names of [data.categories, data.properties, data.scripts, data.extensions]) {
        assert.ok(names.size > 70);
        for (const set of names.values()) {
            assert.ok(set < data.sets.length);
        }
    }
    for (const [name, set] of data.categories) {
        const ranges = data.sets[set],
            pattern = new RegExp(`^\\p{${name}}$`, "u");
        for (const [first, last] of ranges) {
            for (const code of [first, last]) {
                assert.ok(pattern.test(String.fromCodePoint(code)), name);
            }
        }
    }
});

test("the characters that `i` makes equal have one representative", () => {
    const folded = new Map(data.folding),
        classes = Map.groupBy(data.folding, ([, first]) => first);
    for (const [first, rows] of classes) {
        assert.equal(first, Math.min(...rows.map(([code]) => code)));
        for (const [code] of rows) {
            assert.ok(new RegExp(`^${String.fromCodePoint(code)}$`, "iu").test(String.fromCodePoint(first)));
        }
    }
    assert.deepEqual(
        [0x212a, 0x4b, 0x6b].map(code => folded.get(code)),
        [0x4b, 0x4b, 0x4b],
    );
    assert.deepEqual(
        [0x1fd3, 0x390, 0xdf, 0x1e9e, 0x31].map(code => folded.get(code)),
        [0x390, 0x390, 0xdf, 0xdf, undefined],
    );
    // A character without a row is equal to no other one that has one or changes at all.
    const text = data.folding.map(([code]) => String.fromCodePoint(code)).join("");
    for (const [code] of [...data.upper, ...data.lower]) {
        if (!folded.has(code)) {
            assert.equal(new RegExp(String.fromCodePoint(code), "iu").test(text), false);
        }
    }
});
