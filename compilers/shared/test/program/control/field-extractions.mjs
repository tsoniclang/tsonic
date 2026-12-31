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
}
