import assert from "node:assert/strict";
import { test } from "node:test";
import { selection } from "../bodies/readings.mjs";

const pair = `
    class Pair {
        first: int32[];
        second: int32[];
        constructor() { this.first = []; this.second = []; }
    }
    function consume(xs: owned<int32[]>): void {}
`;

function observe(api, source) {
    const selected = selection(api, { library: true, source }, "run");
    return (name, local, position) => {
        const body = api.textBody(selected, name, null);
        const binding = body.bindings.find(row => row.name === local);
        assert.ok(binding, local);
        const { taken, ended, unknown } = api.fieldExtraction(selected, binding, position);
        return { taken, ended, unknown };
    };
}

const clean = { taken: false, ended: false, unknown: false };
const taken = { ...clean, taken: true };
const ended = { ...clean, ended: true };

export function extractionTests(client) {
    placeTests(client);
    test("refilling a nested hole preserves the take on each containing type across bodies", () => {
        const read = observe(
            client(),
            pair +
                `
            class Outer { inner: Pair; constructor() { this.inner = new Pair(); } }
            function refill(p: owned<Outer>): void {
                consume(move(p.inner.first));
                p.inner.first = [];
            }
            function other(q: owned<Pair>): void { q.second = []; }
            export function run(): void { refill(new Outer()); other(new Pair()); }
        `,
        );
        assert.deepEqual(read("refill", "p", 0), taken);
        assert.deepEqual(read("other", "q", 0), taken);
        assert.deepEqual(read("other", "q", 1), ended);
    });

    test("a failed construction and a whole owner end leave all assembled fields intact", () => {
        const read = observe(
            client(),
            `
            class Half {
                first: int32[];
                second: int32[];
                constructor(stop: boolean) {
                    this.first = [];
                    if (stop) throw new Error("stop");
                    this.second = [];
                }
            }
            function receive(x: owned<Half>): void {}
            export function run(stop: boolean): void { receive(new Half(stop)); }
        `,
        );
        assert.deepEqual(read("receive", "x", 0), clean);
        assert.deepEqual(read("receive", "x", 1), clean);
    });

    test("destructuring takes the layout fields while a nonselected use contributes nothing", () => {
        const read = observe(
            client(),
            pair +
                `
            function split(p: owned<Pair>): void {
                const { first, second } = move(p);
                consume(move(second));
                consume(move(first));
            }
            function unused(q: owned<Pair>): void { q.second = []; }
            export function run(): void { split(new Pair()); }
        `,
        );
        assert.deepEqual(read("split", "p", 0), taken);
        assert.deepEqual(read("split", "p", 1), taken);
    });

    test("an outside use is unknown even beside selected takes and ends of the same field", () => {
        const read = observe(
            client(),
            pair +
                `
            export function run(p: owned<Pair>): void {
                p.first = [];
                consume(move(p.first));
                p.first = [];
            }
        `,
        );
        assert.deepEqual(read("run", "p", 0), { taken: true, ended: true, unknown: true });
        assert.deepEqual(read("run", "p", 1), { ...clean, unknown: true });
    });
    test("a final implicit field transfer counts while an observation of its sibling does not", () => {
        const read = observe(
            client(),
            `
            class Text { left: string; right: string; constructor() { this.left = "a"; this.right = "b"; } }
            function use(s: owned<string>): string { return move(s); }
            export function run(x: owned<Text>): string { const y = x.left; return use(y) + x.right; }
        `,
        );
        assert.deepEqual(read("run", "x", 0), { ...taken, unknown: true });
        assert.deepEqual(read("run", "x", 1), { ...clean, unknown: true });
    });

    test("a record initializer can fail after an earlier field has acquired storage", () => {
        const read = observe(
            client(),
            `
            function next(stop: boolean): int32 { if (stop) throw new Error("stop"); return 2; }
            export function run(stop: boolean): int32 {
                const pair: { first: int32[], second: int32 } = { first: [], second: next(stop) };
                return pair.second;
            }
        `,
        );
        assert.deepEqual(read("run", "pair", 0), clean);
        assert.deepEqual(read("run", "pair", 1), clean);
    });
}

// Keep the two storage keys independent. The field is a union and its
// payload is also supplied as a separate input of the same closed type.
function places(api, { reference = false, change = false, outside = false, body, helper = "" }) {
    const source = `
        ${reference ? "@reference" : ""} class Cell { n: int32; constructor() { this.n = 1; } }
        class Box { item: Cell | null; constructor() { this.item = new Cell(); } }
        ${helper}
        ${outside ? "export " : ""}function probe(box: ${change ? "mut<Box>" : "Box"}, option: Cell | null, other: Cell): int32 {
            ${body}
        }
        ${outside ? "" : "export function run(): int32 { let b = new Box(); return probe(b, null, new Cell()); }"}
    `;
    const selected = selection(api, { library: true, source }, outside ? "probe" : "run");
    const bindings = api.textBody(selected, "probe", null).bindings;
    const input = name => {
        const row = bindings.find(b => b.name === name);
        assert.ok(row, name);
        return row;
    };
    return {
        field: api.fieldNeedsPlace(selected, input("box"), 0),
        arm: api.armNeedsPlace(selected, input("option"), input("other")),
    };
}

function placeTests(client) {
    const read = "if (box.item === null) return 0; return box.item.n;";
    const confined = { field: false, arm: false };
    const required = { field: true, arm: true };
    test("field and arm places distinguish nested changes from a confined read", () => {
        const api = client();
        assert.deepEqual(places(api, { change: true, body: read }), confined);
        assert.deepEqual(
            places(api, { change: true, body: "if (box.item === null) return 0; box.item.n = 2; return 2;" }),
            required,
        );
        assert.deepEqual(places(api, { change: true, body: "box.item = null; return 0;" }), {
            field: true,
            arm: false,
        });
    });
    test("field and arm places distinguish returned loans from calls that read by value", () => {
        const api = client();
        const helper = "function read(c: Cell): int32 { return c.n; }";
        assert.deepEqual(
            places(api, { helper, body: "if (box.item === null) return 0; return read(box.item);" }),
            confined,
        );
        const borrow =
            'function pick(b: Box): borrow<Cell, b> { if (b.item === null) throw new Error("absent"); return b.item; }';
        assert.deepEqual(places(api, { helper: borrow, body: "return pick(box).n;" }), required);
    });
    test("field and arm places distinguish identity from a comparison of the values", () => {
        const api = client();
        const prefix = "if (box.item === null) return 0; return ";
        assert.deepEqual(places(api, { reference: true, body: prefix + "box.item.n === other.n ? 1 : 0;" }), confined);
        assert.deepEqual(places(api, { reference: true, body: prefix + "box.item === other ? 1 : 0;" }), required);
    });
    test("field and arm places include unknown callers even beside a confined read", () => {
        const api = client();
        assert.deepEqual(places(api, { body: read }), confined);
        assert.deepEqual(places(api, { outside: true, body: read }), required);
    });
}
