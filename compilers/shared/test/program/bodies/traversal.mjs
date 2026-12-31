import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";

const cells = `
    import { UnsafeCell, enclose, access, inspect } from "lang:cell";
    import { unsafe } from "lang:unsafe";
    class Counter {
        count: UnsafeCell<int32>;
        constructor() { this.count = enclose<int32>(0); }
        increment(): void {
            let n: mut<int32> = unsafe(() => access(this.count));
            n += 1;
        }
        value(): int32 { return unsafe(() => inspect(this.count)); }
    }
`;

export const traversals = [
    {
        name: "sum",
        source: `export function sum(xs: int32[]): int32 {
            let total: int32 = 0;
            for (const x of xs) {
                if (x > 0) total += x;
            }
            return total;
        }`,
        protocol: "elements",
        access: "lend",
        requiresBacking: false,
        unchanged: true,
    },
    {
        name: "returning a loan of the same integer preserves its backing",
        requiresBacking: true,
        source: `export function first(xs: int32[], fallback: int32): borrow<int32, xs | fallback> {
            for (const x of xs) {
                if (x > 0) return x;
            }
            return fallback;
        }`,
        protocol: "elements",
        access: "lend",
        unchanged: true,
    },
    {
        name: "mutation through a saved element loan",
        source:
            cells +
            `
            export function run(xs: Counter[]): int32 {
                if (xs.len() === 0) return 0;
                const first: borrow<Counter> = xs[0];
                for (const x of xs) {
                    if (x.value() === 0) first.increment();
                }
                return first.value();
            }`,
        protocol: "elements",
        access: "lend",
        unchanged: false,
    },
    {
        name: "mutation inside a selected call",
        source:
            cells +
            `
            function update(c: Counter): void { c.increment(); }
            export function run(xs: Counter[]): void {
                for (const x of xs) update(x);
            }`,
        protocol: "elements",
        access: "lend",
        unchanged: false,
    },
    {
        name: "an independent cursor advances while its source stays fixed",
        source: `
            import { operators } from "lang:arithmetic";
            class Walk {
                values: borrow<int32[], values>;
                i: uint32;
                constructor(values: int32[]) { this.values = values; this.i = 0; }
                [operators.next](this: mut<Walk>): borrow<int32 | null, values> {
                    if (this.i === this.values.len()) return null;
                    const at = this.i;
                    this.i += 1;
                    return this.values[at];
                }
            }
            class Bag {
                items: int32[];
                constructor() { this.items = [1]; }
                [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.items); }
            }
            export function run(items: Bag): borrow<int32, items> {
                for (const item of items) {
                    if (item > 1) return item;
                }
                throw new Error("empty");
            }`,
        protocol: "cursor",
        access: "lend",
        unchanged: true,
    },
    {
        name: "the complete cursor result supplies cleanup after its owned arm moves",
        source: `
            import { operators } from "lang:arithmetic";
            class Item {
                n: int32;
                constructor(n: int32) { this.n = n; }
                @drop release(this: mut<Item>): void {}
            }
            class Walk {
                n: borrow<int32, n>;
                constructor(n: int32) { this.n = n; }
                [operators.next](this: mut<Walk>): Item | null {
                    if (this.n === 0) return null;
                    return new Item(this.n);
                }
            }
            class Bag {
                n: int32;
                constructor() { this.n = 1; }
                [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.n); }
            }
            export function run(items: Bag): int32 {
                for (const item of items) {
                    if (item.n === 1) break;
                    return item.n;
                }
                return 0;
            }`,
        protocol: "cursor",
        access: "move",
    },
    {
        name: "an owned producer item is consumed",
        source: `
            class Item { n: int32; constructor(n: int32) { this.n = n; } }
            function* items(): Sequence<Item> { yield new Item(2); yield new Item(6); }
            function take(item: owned<Item>): int32 { return item.n; }
            export function run(): int32 {
                let sum: int32 = 0;
                for (const item of items()) sum += take(move(item));
                return sum;
            }`,
        protocol: "producer",
        access: "move",
    },
];

export function cursorDecisions(api) {
    for (const { source } of traversals.filter(example => example.protocol === "cursor")) {
        const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
        const result = api.checkSource(build(api, project));
        assert.deepEqual(result.diagnostics, []);
        const selection = api.textSelection(result.assembly, "run");
        const body = api.textBody(selection, "run", null);
        const loop = body.rows.statements.find(row => api.variantStatement(row.kind) === "Traversal").kind.value;
        const { advance } = loop.protocol.value;
        assert.deepEqual(advance.handoff, loop.request);
        assert.ok(advance.decision);
        assert.deepEqual(advance.decision.node.value, advance.expression);
        const call = api.textExpression(body, advance.expression);
        const event = call.events[advance.decision.phase];
        assert.deepEqual(event.point, advance.decision);
        assert.equal(api.phaseName(event.phase), "Test");
        assert.ok(event.reachable);
        const outcomes = api.eventAt(event, 0);
        assert.equal(api.variantOutcome(outcomes.yes), "Path");
        assert.equal(api.variantOutcome(outcomes.no), "Path");
        assert.notDeepEqual(advance.decision, loop.exhausted);
        assert.notDeepEqual(advance.decision, loop.deliver.point);
    }

    // for await uses the producer protocol. Its request carries exhaustion directly.
    const source = `
        async function* values(): AsyncSequence<int32> { yield 1; }
        export async function run(): Task<int32> {
            for await (const item of values()) { return item; }
            return 0;
        }
    `;
    const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
    const checked = api.checkSource(build(api, project));
    assert.deepEqual(checked.diagnostics, []);
    const body = api.textBody(api.textSelection(checked.assembly, "run"), "run", null);
    const row = body.rows.statements.find(row => api.variantStatement(row.kind) === "Traversal");
    const loop = row.kind.value;
    assert.equal(api.variantProtocol(loop.protocol), "Producer");
    assert.ok(loop.waiting);
    const request = row.events[loop.request.phase];
    assert.deepEqual(request.point, loop.request);
    assert.ok(api.eventAt(request, 0).exhausted);
}

export function checkTraversal(api, { name, source, protocol, access, unchanged, requiresBacking }) {
    const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, [], name);
    assert.ok(result.assembly, name);
    assert.equal(api.libraryEntries(result.assembly), 1, name);
    const actual = api.readDelivery(result.assembly);
    assert.equal(actual.protocol, protocol, name);
    assert.equal(actual.access, access, name);
    if (requiresBacking !== undefined) {
        assert.equal(actual.requiresBacking, requiresBacking, name);
        assert.equal(actual.addressRequired, false, name);
    }
    if (unchanged !== undefined) {
        assert.equal(actual.unchanged, unchanged, name);
    }
}
