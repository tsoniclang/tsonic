import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("common:text contains the pinned Unicode case mappings and context ranges", async () => {
    const source = pathToFileURL(resolve(process.env.TSONIC_SHARED, "scripts/unicode.mjs"));
    const { version, unicode } = await import(source);
    assert.equal(process.versions.unicode, version);
    const tables = await readFile(new URL("../../../../common/src/text/data.ts", import.meta.url), "utf8");
    const { upper, lower, cased, ignorable } = unicode();

    function words(name) {
        const row = tables.split("\n").find(line => line.startsWith("export const " + name + ":"));
        const digits = JSON.parse(row.split(" = ")[1].slice(0, -1));
        assert.equal(digits.length % 4, 0);
        return digits.match(/.{4}/g).map(word => parseInt(word, 36));
    }

    for (const [name, data] of [
        ["upperData", upper],
        ["lowerData", lower],
    ]) {
        const expected = [...data].sort(([a], [b]) => a - b).flatMap(([c, result]) => [c, result.length, ...result]);
        assert.deepEqual(words(name), expected);
    }
    assert.deepEqual(words("casedData"), [cased.length, ...cased.flat()]);
    assert.deepEqual(words("ignoredData"), [ignorable.length, ...ignorable.flat()]);
});
