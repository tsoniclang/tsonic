import assert from "node:assert/strict";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { moduleOf } from "../support/foreign.mjs";
import { build, run, sandbox } from "../support/project.mjs";

// How a program begins and ends: with a `main` that gives nothing, and with one that gives a task. The rules are in part 15,
// section 2, of the low-level design of the compiler.
const native = `
    export function note(code) { console.log(code); }
    export function later(n) { return new Promise(done => setTimeout(done, 5, n)); }
    export function never() { return new Promise(() => {}); }
`;
const declared = moduleOf("events", [
    { declaration: "note(code: int32): void", parameters: { code: { escapes: "no" } } },
    { declaration: "later(n: int32): Task<int32>", parameters: { n: { escapes: "no" } } },
    { declaration: "never(): Task<int32>" },
]);
const common = `import { note, later, never } from "./events.js";
class Token { id: int32; constructor(n: int32) { this.id = n; } @drop dispose(this: mut<Token>): void { note(this.id); } }
`;

// Builds the program and starts it. The start of a program with `worker` is the same.
function started(main, status, worker) {
    const at = sandbox({ ...declared, "events.mjs": native, "main.ts": common + main });
    build(at, { worker });
    return run(at, ["out/start.mjs"], { status });
}

for (const worker of [false, true]) {
    const where = worker ? " with worker" : "";

    test("a main that gives a task ends when the task ends" + where, () => {
        const { stdout } = started(
            `export async function main(): Task<void> { const held = new Token(1); note(await later(2)); note(await later(3)); }`,
            0,
            worker,
        );
        assert.equal(stdout, "2\n3\n1\n");
        const plain = started(
            `async function body(): Task<void> { note(await later(5)); }\nexport function main(): Task<void> { note(4); return body(); }`,
            0,
            worker,
        );
        assert.equal(plain.stdout, "4\n5\n");
    });

    test("an error of main ends the program in the same way before, at and after the first wait" + where, () => {
        const fail = 'const held = new Token(1); throw new Error("own");';
        const programs = [
            "export function main(): void { " + fail + " }",
            "export async function main(): Task<void> { " + fail + " }",
            "export async function main(): Task<void> { note(await later(2)); " + fail + " }",
            "function early(): boolean { return true; }\nasync function rest(): Task<void> { note(9); }\nexport function main(): Task<void> { if (early()) { " +
                fail +
                " } return rest(); }",
        ];
        const [first, ...others] = programs.map(program => started(program, 1, worker));
        const said = text => text.split("\n").filter(line => line === "Error: own");
        assert.deepEqual([first.stdout, ...others.map(row => row.stdout)], ["1\n", "1\n", "2\n1\n", "1\n"]);
        assert.equal(said(first.stderr).length, 1);
        for (const { stderr } of others) {
            assert.deepEqual(said(stderr), said(first.stderr));
        }
    });

    test("an uncaught language error has the specified line and exit code" + where, () => {
        const divide = "function divide(n: int32): int32 { return 1 / n; }\n";
        for (const main of [
            "export function main(): void { note(divide(0)); }",
            "export async function main(): Task<void> { note(divide(await later(0))); }",
        ]) {
            const { stderr } = started(divide + main, 1, worker);
            assert.equal(stderr.split("\n").filter(line => line === "Error: Division by zero").length, 1, stderr);
        }
    });

    test("a wait that nothing can end gives code 13" + where, () => {
        const { stdout } = started(
            "export async function main(): Task<void> { note(1); note(await never()); }",
            13,
            worker,
        );
        assert.equal(stdout, "1\n");
    });
}

const { shutdown } = await import(
    new URL("../../../cli/command/test/shutdown.mjs", import.meta.resolve("@tsonic/host/build"))
);

for (const { name, source, trace, code, error } of shutdown) {
    test("entry and background failure on Node: " + name, () => {
        const cwd = sandbox({ "main.ts": source });
        writeFileSync(
            join(cwd, "package.json"),
            JSON.stringify({ type: "module", private: true, dependencies: { "@tsonic/node-js": "*" } }),
        );
        const scoped = join(cwd, "node_modules/@tsonic");
        mkdirSync(scoped, { recursive: true });
        symlinkSync(resolve("node_modules/@tsonic/node-js"), join(scoped, "node-js"), "dir");
        build(cwd);
        const result = run(cwd, ["out/start.mjs"], { status: code });
        assert.equal(readFileSync(join(cwd, "trace"), "utf8"), trace);
        if (error) {
            assert.equal(result.stderr.split("\n").filter(line => line === error).length, 1, result.stderr);
        }
    });
}

test("closing a generator ends its live owner before main returns and the late task result afterwards", () => {
    const result = started(
        `
        async function make(): Task<Token> {
            const code = await later(3);
            return new Token(code);
        }
        async function* rows(): AsyncSequence<int32> {
            const owner = new Token(1);
            const pending = make();
            try {
                yield 6;
                const delivered = await move(pending);
                note(delivered.id);
            } finally { note(2); }
        }
        export async function main(): Task<void> {
            for await (const item of rows()) { note(item); break; }
            note(4);
        }
    `,
        0,
        false,
    );
    assert.equal(result.stdout, "6\n2\n1\n4\n3\n");
});
