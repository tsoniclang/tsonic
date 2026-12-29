import assert from "node:assert/strict";
import { test } from "node:test";

export function traversalTests(client, compile) {
    localTraversals(client, compile);
    nativeTraversals(client, compile);
}

function localTraversals(client, compile) {
    test("a synchronous external sequence has a single traversal without a local frame", () => {
        const api = client();
        const native = "export declare function source(): Sequence<int32>;";
        const facts = {
            fails: true,
            failslater: true,
            failsclose: true,
            thread: "any",
            requires: "nothing",
            reenters: false,
            inputs: [],
        };
        const named = { "native.ts": [{ name: "source", id: "outside", facts }] };
        for (const [body, expected, running = expected, starts = !expected] of [
            ["function run(): void { for (const n of source()) { break; } }", true],
            ['function run(): void { const xs = source(); for (const n of move(xs)) throw new Error("item"); }', true],
            [
                "function run(c: boolean): void { const xs = source(); if (c) { for (const n of move(xs)) {} } else { for (const n of move(xs)) {} } }",
                false,
            ],
            // A transfer to the caller runs neither a step nor a release here.
            ["function run(): Sequence<int32> { return source(); }", false, false, false],
            ["function* run(): Sequence<int32> { yield* source(); }", false, true],
            ["async function run(): Task<void> { for (const n of source()) await tick(); }", false],
        ]) {
            const text = `import { source } from "./native"; async function tick(): Task<void> {} export ${body}`;
            const assembly = compile({ "entry.ts": text, "native.ts": native }, ["entry.ts"], {}, named, {
                instances: 1000,
                application: false,
                executor: true,
            });
            const program = assembly.program;
            assert.deepEqual([...api.traversals(program, false)], [expected], body);
            assert.deepEqual([...api.traversals(program, true)], [running], body);
            assert.equal(api.entryStarts(program, api.reachOf(assembly, 0), 0), starts, body);
        }
    });

    test("a local traversal needs containment only when placing a frame", () => {
        const api = client();
        const check = (body, expected, producer = "yield 1;", running) => {
            const assembly = compile({
                "entry.ts": `
function* items(): Sequence<int32> { ${producer} }
async function tick(): Task<void> {}
class Ticket { constructor() {} @drop release(this: mut<Ticket>): void {} }
export ${body}`,
            });
            const program = assembly.program;
            assert.deepEqual([...api.traversals(program, false)], expected, body);
            if (running) {
                assert.deepEqual([...api.traversals(program, true)], running, body);
            }
        };
        const fails = 'try { yield 1; } finally { throw new Error("close"); }';
        const loop = "for (const n of items())";
        check(`function run(): void { ${loop} {} }`, [true]);
        check(
            "function run(): void { const xs = items(); for (const n of move(xs)) { break; } }",
            [true],
            "yield 1; yield 2;",
        );
        check(`function run(): Ticket { ${loop} return new Ticket(); return new Ticket(); }`, [true], fails);
        check(`function run(): void { ${loop} throw new Error("body"); }`, [true], fails);
        check(`function run(): void { outer: ${loop} for (const m of items()) { break outer; } }`, [true, true], fails);
        check(
            `function run(): void { outer: ${loop} for (const m of items()) { continue outer; } }`,
            [true, true],
            fails,
        );
        check(
            "function run(c: boolean): void { const xs = items(); if (c) { for (const n of move(xs)) {} } else { for (const n of move(xs)) {} } }",
            [false],
        );
        check(`async function run(): Task<void> { ${loop} { try {} finally { await tick(); } } }`, [false]);
        check(`async function run(): Task<void> { ${loop} {} await tick(); }`, [true]);
        check(`function* run(): Sequence<int32> { ${loop} yield n; }`, [false], fails, [true]);
        check("function* run(): Sequence<int32> { yield* items(); }", [false], fails, [true]);
        check(
            "function* run(n: owned<int32>): Sequence<int32> { if (n > 0) yield* run(n - 1); else yield 0; }",
            [false],
            fails,
            [true],
        );
        check(
            "function* run(stop: owned<boolean>): Sequence<int32> { const xs = items(); yield 1; if (stop) return; yield* move(xs); }",
            [false],
            fails,
            [true],
        );
        check(
            "function* run(c: owned<boolean>): Sequence<int32> { const xs = items(); if (c) yield* move(xs); else yield* move(xs); }",
            [false],
            fails,
            [false],
        );
        check("function* run(): Sequence<int32> { const xs = items(); yield 1; }", [false], fails, [false]);
        check("function run(): Sequence<int32> { return items(); }", [false]);
    });
}

function nativeTraversals(client, compile) {
    test("a native traversal depends on the callbacks retained in this selection only", () => {
        const api = client();
        const native = `export declare function source(): Sequence<int32>;
export declare function keep(f: owned<() => void>): void;`;
        const base = { fails: true, thread: "any", requires: "nothing", reenters: false };
        const named = {
            "native.ts": [
                { name: "source", id: "outside", facts: { ...base, failslater: true, failsclose: true, inputs: [] } },
                {
                    name: "keep",
                    id: "save",
                    facts: { ...base, inputs: [{ keeps: true, escapes: "no", calls: ["later"], accepts: "native" }] },
                },
            ],
        };
        const text = `import { source, keep } from "./native";
async function work(): Task<void> {}
function start(): void { const task = work(); }
export function walk(): void { for (const item of source()) {} }
export function save(): void { keep(start); }`;
        const assembly = compile({ "entry.ts": text, "native.ts": native }, ["entry.ts"], {}, named);
        const program = assembly.program;
        const entries = [...api.programEntries(program)].map(row => row.name);
        const walk = entries.indexOf("walk"),
            save = entries.indexOf("save");
        assert.equal(api.entryStarts(program, api.reachOf(assembly, walk), walk), false);
        assert.equal(api.entryStarts(program, api.reachBoth(assembly, walk, save), walk), true);
    });

    test("a second sequence of the same type still contributes its release", () => {
        const api = client();
        const native = "export declare function source(): Sequence<int32>;";
        const facts = {
            fails: true,
            failslater: true,
            failsclose: true,
            thread: "any",
            requires: "nothing",
            reenters: false,
            inputs: [],
        };
        const named = { "native.ts": [{ name: "source", id: "outside", facts }] };
        const text = `import { source } from "./native";
export function run(): void { const other = source(); for (const n of source()) {} }`;
        const assembly = compile({ "entry.ts": text, "native.ts": native }, ["entry.ts"], {}, named);
        const program = assembly.program;
        assert.equal(api.entryStarts(program, api.reachOf(assembly, 0), 0), true);
    });
}
