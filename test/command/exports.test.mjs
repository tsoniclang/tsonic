import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { mkdir, mkdtemp, realpath, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { exported } from "../../command/reader.mjs";

async function read(files) {
    const root = await mkdtemp(join(tmpdir(), "js-exports-"));
    for (const [name, text] of Object.entries(files)) {
        const path = join(root, name);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, text);
    }
    return exported(join(root, "main.mjs")).names.sort();
}

test("star resolution never grants a missing binding, a default or a wildcard", async () => {
    assert.deepEqual(await read({
        "main.mjs": 'export * from "./a.mjs"; throw new Error("executed");',
        "a.mjs": 'export * from "./b.mjs"; export default function hidden() {}',
        "b.mjs": 'export * from "./a.mjs"; export const { n: present } = {}; throw new Error("executed");',
    }), ["present"]);
    for (const source of ['export * from "./absent.mjs";', 'export * as api from "./absent.mjs";',
        'export { missing as offered } from "./a.mjs";', 'export { nonexistent };', 'export const invalid = ;']) {
        assert.deepEqual(await read({ "main.mjs": source, "a.mjs": "export const other = 1;" }), []);
    }
});

test("a diamond yields one defining binding, conflicting stars yield none and explicit exports win", async () => {
    const sources = {
        "left.mjs": 'import { n as local } from "./source.mjs"; export { local as shared }; export const chosen = 1;',
        "right.mjs": 'export { n as shared } from "./source.mjs"; export const chosen = 2;',
        "source.mjs": "export const n = 3;",
    };
    const stars = 'export * from "./left.mjs"; export * from "./right.mjs";';
    assert.deepEqual(await read({ ...sources, "main.mjs": stars }), ["shared"]);
    assert.deepEqual(await read({ ...sources, "main.mjs": stars + 'export { chosen } from "./right.mjs";' }), ["chosen", "shared"]);
});

test("class methods follow the defining class through aliases, default and star exports", async () => {
    const definitions = 'export { Local as Point }; class Other { static wrong(){} } class Local { sum(){} static size(){} }';
    assert.deepEqual(await read({
        "main.mjs": 'export * from "./hub.mjs"; export * as shapes from "./classes.mjs";',
        "hub.mjs": 'export { Point as Box } from "./classes.mjs"; export { default as Point } from "./point.mjs";',
        "classes.mjs": definitions,
        "point.mjs": 'export default class { static sum() {} }',
    }), ["Box", "Box#size", "Point", "Point#sum", "shapes"]);
    assert.deepEqual(await read({ "main.mjs": 'export class Point { sum() {} }' }), ["Point"]);
    assert.deepEqual(await read({ "main.mjs": 'export const Point = class { static sum() {} };' }), ["Point", "Point#sum"]);
});

test("package re-exports use the import condition and percent-encoded module paths", async () => {
    assert.deepEqual(await read({
        "main.mjs": 'export * from "fixture"; export * from "./a%3F%23.mjs";',
        "a?#.mjs": "export function second() {}",
        "node_modules/fixture/package.json": JSON.stringify({ name: "fixture", exports: { import: "./module.mjs", require: "./other.cjs" } }),
        "node_modules/fixture/module.mjs": 'export const first = 1; throw new Error("executed");',
    }), ["first", "second"]);
});

test("built-in aliases use the defining host binding and reject absent names", async () => {
    const aliases = await read({
        "main.mjs": 'export * from "./left.mjs"; export * from "./right.mjs"; throw new Error("executed");',
        "left.mjs": 'export { Agent as NativeAgent } from "http";',
        "right.mjs": 'import { Agent as A } from "node:http"; export { A as NativeAgent };',
    });
    assert.ok(aliases.includes("NativeAgent"));
    const methods = await read({ "main.mjs": 'export { URL as WebAddress } from "node:url";' });
    assert.ok(methods.includes("WebAddress#canParse"));
    const star = await read({ "main.mjs": 'export * from "node:http";' });
    assert.ok(star.includes("Agent"));
    assert.ok(!star.includes("default"));
    for (const source of ['export { absent } from "node:http";', 'export { Agent } from "node:absent";']) {
        assert.deepEqual(await read({ "main.mjs": source }), []);
    }
});

test("both reader hosts return requested aliases even when a module was already read", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "js-exports-")));
    const main = join(root, "main.mjs"), part = join(root, "part.mjs"), alias = join(root, "alias.mjs");
    await writeFile(main, 'export * from "./part.mjs"; export { n as other } from "./alias.mjs";');
    await writeFile(part, 'export const n = 1; throw Error("not executed");');
    await symlink(part, alias);
    const expected = { names: ["other", "n"], files: [main, part, alias] };
    assert.deepEqual(exported(main), expected);

    const reader = fileURLToPath(new URL("../../command/reader-process.mjs", import.meta.url));
    const child = spawn(process.execPath, [reader, "3"], { stdio: ["ignore", "ignore", "inherit", "pipe"], timeout: 15000 });
    const closed = once(child, "close");
    const channel = child.stdio[3];
    const input = createInterface({ input: channel });
    const reply = once(input, "line");
    channel.write(JSON.stringify(["exported", main]) + "\n");
    const [line] = await reply;
    channel.end();
    assert.deepEqual(await closed, [0, null]);
    assert.deepEqual(JSON.parse(line), expected);
});
