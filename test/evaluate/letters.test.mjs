import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { letterRows } from "../../scripts/letters.mjs";
import { version } from "../../scripts/unicode.mjs";
import { lowerText, upperText } from "../owners/client.mjs";
import { expected, letterDigest } from "./letter-digest.mjs";

test("every character becomes what Unicode 17.0 says", () => {
    assert.equal(letterDigest(upperText, lowerText), expected);
});

test("the last Σ of a word looks over marks on both sides", () => {
    for (const text of ["", "Σ", "ΑΣ", "ΑΣΑ", "Α.Σ", "Α.Σ.", "ΑΣ.Α", "ΑΣ'' Α", "\u0301Σ", "Α\u0301Σ\u0301", "ΣΣ", "😀Σ", "𐐀Σ", "Σ𐐀", "ʕΣ"]) {
        const changed = lowerText(text);
        assert.equal(changed.replaceAll("ς", "σ"), text.replaceAll("Σ", "σ").toLowerCase(), text);
        if (process.versions.unicode === version) assert.equal(changed, text.toLowerCase(), text);
    }
});

test("the table is what the script writes", { skip: process.versions.unicode !== version && "this Node has other letters" }, async () => {
    assert.equal(await readFile(new URL("../../src/evaluate/letter-rows.ts", import.meta.url), "utf8"), letterRows());
});
