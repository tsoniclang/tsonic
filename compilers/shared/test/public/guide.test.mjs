import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = new URL("../../", import.meta.url);
const cwd = fileURLToPath(root);
const textOf = path => readFile(new URL(path, root), "utf8");
const example = /```js\n([^]*?)```\n\n```text\n([^]*?)```/g;

test("the frontend guide names each public function", async () => {
    const declarations = await textOf("bootstrap/host.d.ts");
    const guide = await textOf("../../docs/guide/frontend.md");
    const names = new Set(guide.match(/[a-zA-Z_]\w*/g));
    const functions = [...declarations.matchAll(/^export function (\w+)\(/gm)].map(match => match[1]);
    assert.ok(functions.length > 0);
    assert.deepEqual(
        functions.filter(name => !names.has(name)),
        [],
    );
});

test("every program in the guide prints what the guide shows", async () => {
    const guide = await textOf("../../docs/guide/frontend.md");
    const examples = [...guide.matchAll(example)];
    assert.equal(examples.length, guide.split("```js\n").length - 1);
    for (const [, code, expected] of examples) {
        const { stdout } = await run(process.execPath, ["--input-type=module", "--eval", code], { cwd });
        assert.equal(stdout, expected);
    }
});

test("the reader prints what its description shows", async () => {
    const description = await textOf("../../docs/examples/README.md");
    const expected = /inspect\.mjs\n```\n\n```text\n([^]*?)```/.exec(description)[1];
    const { stdout } = await run(process.execPath, ["../../docs/examples/inspect.mjs"], { cwd });
    assert.equal(stdout, expected);
});
