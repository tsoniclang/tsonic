import assert from "node:assert/strict";
import { test } from "node:test";
import { resizeList } from "../../../dist/runtime/array.mjs";
import { compile, exercise, text } from "../../support/project.mjs";
import { foreign, lent } from "../../support/foreign.mjs";
import { examples, native } from "../../support/run-text.mjs";

const cases = await examples("arrays/element-lifetimes");

test("an invalid insertion throws a native Error with the Bounds category", async () => {
    const api = await native(cases["list-part-copy-move"], ["inserted"]);
    assert.throws(() => api.inserted(3), error => error instanceof Error && error.name === "Error" && error.category === "Bounds");
});

test("a list of bytes shows only what it contains, and a part of a part counts from its own start", () => {
    const output = foreign(`
        import { sum } from "./foreign.js";
        export function reserved(): float64 { let list: uint8[] = [1, 2, 3]; list.reserve(8); list.add(4); list.pop(); return sum(list); }
        export function part(from: uint32, to: uint32): float64 { const list: uint8[] = [1, 2, 4, 8, 16, 32]; return sum(list.slice(1, 5).slice(from, to)); }
        export function change(): string { let list: int32[] = [1, 2, 3, 4, 5]; { let part: mut<Slice<int32>> = list.slice(1); let inner: mut<Slice<int32>> = part.slice(1, 3); inner[0] = 9; } return \`\${list[1]}\${list[2]}\${list[3]}\`; }
    `, ["reserved", "part", "change"], [{ declaration: "sum(bytes: Slice<uint8>): float64", rules: { inputs: [lent] } }], { native: `
        export const seen = [];
        export function sum(bytes) { seen.push(bytes.constructor.name, bytes.length); return bytes.reduce((sum, value) => sum + value, 0); }
    ` });
    exercise(output, `
        import { seen } from "./foreign.mjs";
        assert.equal(api.reserved(), 6);
        assert.deepEqual(seen.splice(0), ["Uint8Array", 3]);
        assert.deepEqual([api.part(0, 4), api.part(1, 3), api.part(2, 2), api.change()], [30, 12, 0, "294"]);
        assert.throws(() => api.part(1, 5), error => error.category === "Bounds");
    `);
});

test("an entry that is missing is not one with an empty value", () => {
    const output = compile({ "main.ts": cases["map-missing-entry"].source }, { names: ["found"] });
    exercise(output, 'assert.deepEqual(["empty", "text", "none"].map(api.found), ["empty", "a", "missing"]);');
    assert.doesNotMatch(text(output, output.manifest.exports[0].module), /undefined/);
});

test("resize fills just the added range, keeps completed copies and releases from the end", () => {
    const list = [];
    resizeList(list, 3, 0, null, null);
    assert.deepEqual(list, [0, 0, 0]);
    resizeList(list, 5, 7, null, null);
    resizeList(list, 5, 9, null, null);
    assert.deepEqual(list, [0, 0, 0, 7, 7]);
    let copies = 0;
    assert.throws(() => resizeList(list, 8, 10, value => {
        if (++copies === 3) throw new Error("copy");
        return value + copies;
    }, null), /copy/);
    assert.deepEqual(list, [0, 0, 0, 7, 7, 11, 12]);
    const released = [];
    resizeList(list, 4, null, null, value => released.push(value));
    assert.deepEqual(released, [12, 11, 7]);
    assert.deepEqual(list, [0, 0, 0, 7]);
});

test("a whole list exchanges named positions after both bounds checks", () => {
    const output = compile({ "main.ts": `
        export function swap(i:uint32,j:uint32):int32 {
            let items:int32[] = [2,7];
            try { items.exchange(i,j); }
            catch (e) { return -(items[0]*10+items[1]); }
            return items[0]*10+items[1];
        }
    ` }, { names: ["swap"] });
    const code = text(output, output.manifest.exports[0].module);
    assert.doesNotMatch(code, /\bexchange\(/);
    assert.match(code, /\|\|[^\n]*>=/);
    assert.match(code, /throw bounds\("Exchange"/);
    exercise(output, `
        assert.equal(api.swap(0, 1), 72);
        assert.equal(api.swap(1, 1), 27);
        assert.equal(api.swap(0, 2), -27);
        assert.equal(api.swap(2, 0), -27);
    `);
});
