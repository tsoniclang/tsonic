import assert from "node:assert/strict";
import { test } from "node:test";
import * as host from "@tsonic/host";
import { build } from "../../cases/current.mjs";

const wide = { modules: 64, bytes: 1000000, nodes: 1000000, diagnostics: 100, depth: 128, work: 100000000, instances: 10000,
    evaluationSteps: 1000000, evaluationFrames: 1000, evaluationBytes: 10000000 };

function check(files, limits = {}) {
    const modules = Object.entries(files).map(([name, text]) => ({ instance: "app", module: name, logical: name + ".ts",
        path: name + ".ts", bytes: new TextEncoder().encode(text), text }));
    return host.checkSource(build(host, { modules, roots: [["app", "entry"]], library: true, maps: [], limits: { ...wide, ...limits } }));
}

// Everything that is reachable from a program, with a number for each object. `rename` is applied to each text.
function rowsOf(root, rename) {
    const known = new Map(), lines = [], waiting = [root];
    const name = value => {
        if (value === null || typeof value !== "object") return typeof value === "string" ? JSON.stringify(rename(value)) : String(value);
        if (!known.has(value)) { known.set(value, known.size); waiting.push(value); }
        return "#" + known.get(value);
    };
    name(root);
    waiting.shift();
    for (const value of waiting) {
        if (value instanceof Uint8Array) { lines.push(rename(new TextDecoder().decode(value))); continue; }
        lines.push(value.constructor.name + " " + Object.entries(value).map(([key, part]) => key + ":" + name(part)).join(" "));
    }
    return lines;
}

// The least limit with which the check has a result.
function least(files, dimension) {
    let low = 0, high = 1000000;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (check(files, { [dimension]: middle }).limit === null) high = middle;
        else low = middle + 1;
    }
    return low;
}

const total = "export function run(items: Indexed<int32>): int32 { let all: int32 = 0; for (const item of items) all = all + item; return all; }";

test("a program that only spells the word is the same as with another word", () => {
    const text = word => `class ${word} { size: uint32; constructor() { this.size = 3; } }
        export function run(${word === "Indexed" ? "indexed" : "indexee"}: uint32): uint32 { return new ${word}().size; }`;
    const one = { entry: text("Indexed") }, two = { entry: text("Indexee") };
    const rename = value => value.replaceAll("ndexed", "ndexee");
    const [first, second] = [check(one), check(two)];
    assert.ok(first.program !== null && second.program !== null);
    const rows = rowsOf(first.program, rename);
    assert.ok(rows.length > 100, rows.length + " rows");
    assert.equal(rows.join("\n") === rowsOf(second.program, rename).join("\n"), true);
    for (const dimension of ["work", "nodes", "bytes", "modules"]) assert.equal(least(one, dimension), least(two, dimension), dimension);
});

test("a program that uses it has the same modules, nodes and bytes", () => {
    const one = { entry: total }, two = { entry: total.replace("Indexed", "Indexee") };
    for (const dimension of ["nodes", "bytes", "modules"]) assert.equal(least(one, dimension), least(two, dimension), dimension);
    const program = check(one).program;
    assert.deepEqual(host.programModules(program).map(row => [row.instance ?? row.key?.instance, row.module ?? row.key?.module]), [["app", "entry"]]);
    assert.deepEqual(host.programEntries(program).map(row => row.name), ["run"]);
});

test("no name of the program or of the project leads to the source", () => {
    for (const name of ["language", "Indexed", "names/declarations/language"]) {
        const files = { [name]: "export interface Indexed<T> { size(): T; }", entry: `import * as other from "./${name}.ts";
            export function run(items: other.Indexed<int32>, more: Indexed<int32>): uint32 { return uint32(items.size()) + more.count(); }` };
        const result = check(files);
        assert.deepEqual(result.diagnostics.map(row => row.code), [], name);
        assert.equal(host.programModules(result.program).length, 2, name);
    }
});

// The text and the module of each place that a result shows.
function placesOf(result) {
    const rows = [];
    const visit = value => {
        if (value === null || typeof value !== "object" || value instanceof Uint8Array) return;
        if (typeof value.start === "number" && typeof value.module === "string") rows.push(value);
        for (const part of Object.values(value)) visit(part);
    };
    visit(result.limit);
    for (const row of result.diagnostics ?? []) visit(row);
    return rows;
}

test("a limit that is reached in the source is reported at a place of the program", () => {
    const text = `function sum<S extends Indexed<int32>>(items: S): int32 { let all: int32 = 0; for (const item of items) all = all + item; return all; }
        function made(): int32 { const items: int32[] = [1, 2, 3]; const fixed: int32[2] = [1, 2]; const seen: borrow<Indexed<int32>> = items; return sum(items) + sum(fixed) + seen.at(0); }
        const all: int32 = made();
        export function run(): int32 { return all; }`;
    const files = { entry: text };
    let count = 0;
    for (const [dimension, step] of [["work", 1], ["instances", 1], ["evaluationSteps", 1], ["evaluationFrames", 1], ["evaluationBytes", 7]]) {
        const most = least(files, dimension);
        assert.ok(most > 1, dimension);
        const stride = Math.max(step, Math.floor(most / 400));
        for (let limit = 0; limit < most; limit += stride) {
            const result = check(files, { [dimension]: limit });
            assert.ok(result.limit !== null, dimension + " " + limit);
            for (const place of placesOf(result)) {
                count += 1;
                assert.equal(place.module, "entry", dimension + " " + limit);
                assert.ok(place.start <= place.end && place.end <= text.length, dimension + " " + limit);
            }
        }
    }
    assert.ok(count > 500, count + " places");
});
