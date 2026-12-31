import assert from "node:assert/strict";
import { test } from "node:test";

export function nativeReleaseTests(client, other, compile, free, reaching, differences) {
    test("a native release reaches retained program code and preserves unknown callbacks", () => {
        const api = client(),
            slow = other();
        const native = `
export declare class Problem {}
export declare function get(): Problem;
export declare function keep(run: owned<() => void>): void;
export declare function now(run: () => void): void;
export declare function unknown(): () => void;
`;
        const value = { ...free, reenters: false, inputs: [] };
        const named = Object.entries({
            Problem: { category: "owner", release: "platform" },
            get: value,
            unknown: value,
            keep: {
                ...free,
                fails: true,
                inputs: [{ keeps: true, escapes: "no", calls: ["later"], accepts: "native" }],
            },
            now: {
                ...free,
                fails: true,
                reenters: true,
                inputs: [{ escapes: "no", calls: ["during"], accepts: "native" }],
            },
        }).map(([name, facts]) => ({ name, facts, id: "native#" + name }));
        for (const [use, expected] of [
            ["", false],
            ["now(start);", false],
            ["keep(quiet);", false],
            ["keep(start);", true],
            ["keep(unknown());", true],
        ]) {
            const text = `
import { get, keep, now, unknown } from "./native.js";
async function work(): Task<void> {}
function start(): void { const task = work(); }
function quiet(): void {}
function release(): void { const error = get(); }
export function main(): void { release(); ${use} }`;
            const program = compile(text, { native, named });
            const found = reaching(program, api.startsTask(program));
            assert.equal(found.release("Problem"), expected, use);
            assert.equal(found.bodies.includes("release"), expected, use);
            assert.deepEqual(differences(program, compile(text, { client: slow, native, named })), [], use);
        }
    });
    test("only the callback returned from an entry can reach an unrelated platform release", () => {
        const api = client(),
            slow = other();
        const native = "export declare class Problem {}\nexport declare function get(): Problem;";
        const named = [
            { name: "Problem", id: "native#Problem", facts: { category: "owner", release: "platform" } },
            { name: "get", id: "native#get", facts: { ...free, reenters: false, inputs: [] } },
        ];
        for (const [entry, expected] of [
            ["export function run(f: mut<() => void>): void { const error = get(); }", false],
            ["export function run(f: owned<() => void>): () => void { const error = get(); return move(f); }", true],
        ]) {
            const text = 'import { get } from "./native.js";\n' + entry;
            const options = { native, named, library: true };
            const program = compile(text, options);
            assert.equal(reaching(program, api.startsTask(program)).release("Problem"), expected, entry);
            assert.deepEqual(differences(program, compile(text, { ...options, client: slow })), [], entry);
        }
    });

    test("the independent search agrees on the step and every end of one native traversal", () => {
        const api = client(),
            slow = other();
        const native = "export declare function source(): Sequence<int32>;";
        const facts = { ...free, reenters: false, fails: true, failslater: true, failsclose: true, inputs: [] };
        const named = [{ name: "source", id: "source", facts }];
        for (const [body, expected] of [
            ["for (const n of source()) {}", false],
            ["const xs = source(); for (const n of move(xs)) { break; }", false],
            ["const xs = source();", true],
            ["const xs = source(); for (const n of source()) {}", true],
        ]) {
            const text = `import { source } from "./native"; export function main(): void { ${body} }`;
            const program = compile(text, { native, named });
            const found = reaching(program, api.startsTask(program));
            assert.equal(found.bodies.includes("main"), expected, body);
            assert.deepEqual(differences(program, compile(text, { client: slow, native, named })), [], body);
        }
    });

    test("an external function that needs an object of the thread is asked for by its callers", () => {
        const api = client();
        const native = "export declare function count(n: int32): void;\nexport declare function print(n: int32): void;";
        const named = ["count", "print"].map(name => ({
            id: "native#" + name,
            name,
            facts: { ...free, inputs: [{ keeps: false, escapes: "no" }] },
        }));
        const program = compile(
            `
import { count, print } from "./native.js";
function counts(): void { count(1); }
function prints(): void { print(1); }
export function main(): void { counts(); prints(); }
`,
            { native, named },
        );
        assert.deepEqual(reaching(program, api.usesExternal(program, "count")).bodies, ["counts", "main"]);
    });
}
