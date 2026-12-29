import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

const header = `import { operators } from "lang:arithmetic";
class Item { n: int32; constructor(n: int32) { this.n = n; } }
type Entry<K, V> = { key: borrow<K>, value: borrow<V> };
function pair(x: Item): origins<Entry<Item, Item>, x> { return { value: x, key: x }; }
`;
function check(body, expected = null) {
    const p = api.createProject(false);
    api.limitSource(p, 64, 1000000, 100000, 100);
    api.limitAnalysis(p, 256, 10000000, 5000);
    api.limitEvaluation(p, 1000000, 128, 8000000);
    api.addModule(p, "pkg", "entry.ts", Buffer.from(header + body));
    api.addRoot(p, "pkg", "entry.ts");
    const { assembly, issue, limit, diagnostics } = api.checkSource(p);
    const program = assembly?.program ?? null;
    const details = JSON.stringify([issue, limit, diagnostics.slice(0, 4)]);
    assert.equal(program !== null, expected === null, details);
    if (Array.isArray(expected)) {
        const source = header + body;
        const excerpt = site => source.slice(site.start, site.end);
        assert.deepEqual(
            diagnostics.map(d => [d.code, excerpt(d.site), ...d.related.map(excerpt)]),
            expected,
        );
    } else if (expected !== null) {
        assert.ok(
            diagnostics.some(d => d.code === expected),
            details,
        );
    }
}
test("project a substituted loan field", () =>
    check(`
export function read(x: Item): int32 { const entry = pair(x); return entry.key.n + entry.value.n; }`));
test("unpack both loan cells without taking either referent", () =>
    check(`
export function read(x: Item): int32 { const {key, value} = pair(x); return key.n + value.n; }`));
test("a returned cell cannot borrow a local referent", () =>
    check(
        `
export function read(x: Item): origins<Entry<Item, Item>, x> {
    const y = new Item(1);
    return { key: x, value: y };
}`,
        "ORIGIN02",
    ));
test("a change to the lender invalidates each unpacked loan", () =>
    check(
        `
export function read(x: mut<Item>): int32 {
    const { key, value } = pair(x);
    x.n = 8;
    return key.n + value.n;
}`,
        [
            ["LOAN02", "key.n", "key"],
            ["LOAN02", "value.n", "value"],
        ],
    ));
test("the lender is writable after the last use of both cells", () =>
    check(`
export function read(x: mut<Item>): int32 {
    const { key, value } = pair(x);
    const sum = key.n + value.n;
    x.n = 8;
    return sum;
}`));
test("for-of unpacks the two loans of a cursor result", () =>
    check(`
class Cursor {
    source: borrow<Item, source>;
    constructor(source: Item) { this.source = source; }
    [operators.next](this: mut<Cursor>): origins<Entry<Item, Item> | null, source> {
        return { key: this.source, value: this.source };
    }
}
class Table {
    item: Item;
    constructor() { this.item = new Item(2); }
    [operators.iterate](this: Table): origins<Cursor, this> { return new Cursor(this.item); }
}
export function read(table: Table): int32 {
    for (const { key, value } of table) return key.n + value.n;
    return 0;
}`));
