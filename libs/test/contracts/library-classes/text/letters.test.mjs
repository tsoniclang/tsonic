import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import {
    upperData,
    upperIndex,
    lowerData,
    lowerIndex,
    casedData,
    ignoredData,
} from "../../../../common/src/text/data.ts";
import { aliases, locations, rangeData, foldIndex, foldData } from "../../../../common/src/patterns/data.ts";

test("common:text and patterns use the pinned Unicode tables and direct row offsets", async () => {
    const source = pathToFileURL(resolve(process.env.TSONIC_SHARED, "scripts/unicode.mjs"));
    const { version, unicode } = await import(source);
    assert.equal(process.versions.unicode, version);
    const { upper, lower, cased, ignorable, sets, categories, properties, scripts, extensions, folding } = unicode();

    for (const [data, index, expected] of [
        [upperData, upperIndex, upper],
        [lowerData, lowerIndex, lower],
    ]) {
        assert.equal(index.length, expected.length);
        let offset = 0;
        for (const [i, [code, result]] of [...expected].sort(([a], [b]) => a - b).entries()) {
            assert.equal(index[i], offset);
            const next = offset + 2 + result.length;
            assert.deepEqual(data.slice(offset, next), [code, result.length, ...result]);
            offset = next;
        }
        assert.equal(offset, data.length);
    }
    assert.deepEqual(casedData, [cased.length, ...cased.flat()]);
    assert.deepEqual(ignoredData, [ignorable.length, ...ignorable.flat()]);

    const offsets = [];
    let end = 0;
    for (const set of sets) {
        offsets.push(end);
        const row = [set.length, ...set.flat()];
        assert.deepEqual(rangeData.slice(end, end + row.length), row);
        end += row.length;
    }
    assert.equal(end, rangeData.length);
    const expected = new Map();
    for (const [map, prefixes] of [
        [categories, ["", "gc=", "General_Category="]],
        [properties, [""]],
        [scripts, ["sc=", "Script="]],
        [extensions, ["scx=", "Script_Extensions="]],
    ]) {
        for (const [name, index] of map) {
            for (const prefix of prefixes) {
                expected.set(prefix + name, offsets[index]);
            }
        }
    }
    assert.equal(aliases.length, locations.length);
    assert.deepEqual(new Map(aliases.map((name, i) => [name, locations[i]])), expected);

    const canonical = new Map(folding);
    assert.equal(foldIndex.length, canonical.size * 2);
    for (let i = 0; i < foldIndex.length; i += 2) {
        const code = foldIndex[i];
        const offset = foldIndex[i + 1];
        if (i > 0) {
            assert.ok(code > foldIndex[i - 2]);
        }
        assert.equal(foldData[offset + 1], canonical.get(code));
        assert.ok(foldData.slice(offset + 1, offset + 1 + foldData[offset]).includes(code));
    }
});
