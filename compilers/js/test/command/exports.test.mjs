import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { Reader } from "../../command/reader.mjs";

async function fixture(context, files) {
    const root = await realpath(await mkdtemp(join(tmpdir(), "js-exports-")));
    context.after(() => rm(root, { recursive: true, force: true }));
    for (const [name, text] of Object.entries(files)) {
        const path = join(root, name);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, text);
    }
    return root;
}

function requested(root, names) {
    const reader = new Reader();
    reader.use("project", root, "./main.js", join(root, "main.js"));
    for (const name of names) {
        reader.name(name);
    }
    reader.read(root);
    return reader;
}

async function bindings(context, files, names) {
    const reader = requested(await fixture(context, files), names);
    return reader
        .steps()
        .filter(([word]) => word === "binding")
        .map(([, , owner, name, form, arity]) => [owner, name, form, arity]);
}

test("star cycles supply named functions once without granting missing or default bindings", async context => {
    const files = {
        "main.js": 'export * from "./a.mjs"; throw new Error("executed");',
        "a.mjs": 'export * from "./b.mjs"; export default function hidden() {}',
        "b.mjs": 'export * from "./a.mjs"; export function present(n) {} throw new Error("executed");',
    };
    assert.deepEqual(await bindings(context, files, ["present", "default", "other"]), [
        [null, "present", "function", 1],
    ]);
    for (const source of [
        'export * from "./absent.mjs";',
        'export * as offered from "./absent.mjs";',
        'export { missing as offered } from "./a.mjs";',
        "export { offered };",
        "export const invalid = ;",
    ]) {
        assert.deepEqual(
            await bindings(context, { "main.js": source, "a.mjs": "export function other() {}" }, ["offered"]),
            [],
        );
    }
});

test("a diamond resolves one binding, conflicting stars need an explicit export", async context => {
    const sources = {
        "left.mjs": 'export { n as shared } from "./source.mjs"; export function chosen() {}',
        "right.mjs": 'export { n as shared } from "./source.mjs"; export function chosen(n) {}',
        "source.mjs": "export function n() {}",
    };
    const stars = 'export * from "./left.mjs"; export * from "./right.mjs";';
    const names = ["shared", "chosen"];
    const shared = [null, "shared", "function", 0];
    assert.deepEqual(await bindings(context, { ...sources, "main.js": stars }, names), [shared]);
    assert.deepEqual(
        await bindings(context, { ...sources, "main.js": stars + 'export { chosen } from "./right.mjs";' }, names),
        [shared, [null, "chosen", "function", 1]],
    );
});

test("class slots follow aliases and default re-exports without exposing a namespace as a class", async context => {
    const files = {
        "main.js": 'export * from "./hub.mjs"; export * as shapes from "./classes.mjs";',
        "hub.mjs": 'export { Point as Box } from "./classes.mjs"; export { default as Point } from "./point.mjs";',
        "classes.mjs":
            "export { Local as Point }; class Other { static wrong(){} } class Local { sum(n){} static size(){} }",
        "point.mjs": "export default class { static sum() {} }",
    };
    assert.deepEqual(await bindings(context, files, ["Box", "Point", "shapes"]), [
        [null, "Box", "class", 0],
        ["Box", "sum", "method", 1],
        ["Box", "size", "static", 0],
        ["Box", "constructor", "constructor", 0],
        [null, "Point", "class", 0],
        ["Point", "sum", "static", 0],
        ["Point", "constructor", "constructor", 0],
    ]);
    assert.deepEqual(
        await bindings(context, { "main.js": "export const Point = class { static sum() {} };" }, ["Point"]),
        [
            [null, "Point", "class", 0],
            ["Point", "sum", "static", 0],
            ["Point", "constructor", "constructor", 0],
        ],
    );
});

test("package re-exports use the import condition and percent-encoded module paths", async context => {
    const files = {
        "main.js": 'export * from "fixture"; export * from "./a%3F%23.mjs";',
        "a?#.mjs": "export function second() {}",
        "node_modules/fixture/package.json": JSON.stringify({
            name: "fixture",
            exports: { import: "./module.mjs", require: "./other.cjs" },
        }),
        "node_modules/fixture/module.mjs": 'export function first() {} throw new Error("executed");',
    };
    assert.deepEqual(await bindings(context, files, ["first", "second"]), [
        [null, "first", "function", 0],
        [null, "second", "function", 0],
    ]);
});

test("link checks built-in aliases by identity and refuses missing names", async context => {
    for (const [source, valid] of [
        ['export * from "./left.mjs"; export * from "./right.mjs"; throw new Error("executed");', true],
        ['export { absent as f } from "node:http";', false],
        ['export { Agent as f } from "node:absent";', false],
    ]) {
        const root = await fixture(context, {
            "main.js": source,
            "main.d.ts": "export function f(): number;",
            "left.mjs": 'export { request as f } from "http";',
            "right.mjs": 'import { request as A } from "node:http"; export { A as f };',
        });
        const reader = requested(root, ["f"]);
        const [, , instance, module] = reader.steps().find(([word]) => word === "found");
        const [, id] = reader.steps().find(([word]) => word === "item");
        reader.site(id, instance, module, "f");
        reader.link(join(root, "out"));
        assert.equal(reader.steps()[0][0], valid ? "function" : "refuse");
    }
});

test("link records both requested file spellings when a re-export follows a symlink", async context => {
    const root = await fixture(context, {
        "package.json": '{"type":"module"}',
        "main.js": 'export * from "./part.mjs"; export { n as other } from "./alias.mjs";',
        "part.mjs": 'export function n() {} throw Error("not executed");',
    });
    const main = join(root, "main.js"),
        part = join(root, "part.mjs"),
        alias = join(root, "alias.mjs");
    await symlink(part, alias);
    const reader = requested(root, ["n", "other"]);
    reader.link(join(root, "out"));
    assert.deepEqual(
        reader
            .steps()
            .filter(([word]) => word === "inputFile")
            .map(([, file]) => file),
        [main, join(root, "package.json"), part, alias],
    );
});

test("explicit JavaScript sources use both transports without execution and refuse changed input", async context => {
    const root = await mkdtemp(join(tmpdir(), "js-source-")),
        folder = join(root, "src");
    context.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(folder);
    const file = join(folder, "a?#.js"),
        types = join(folder, "a?#.d.ts");
    const source = 'throw Error("not executed"); export function f() { return 1; }';
    const declaration = "export function f(): number;";
    const rows = [
        ["use", "app", root, "./a?#.js", file],
        ["name", "f"],
    ];
    for (const change of [file, types]) {
        await writeFile(file, source);
        await writeFile(types, declaration);
        const reader = new Reader();
        for (const [name, ...args] of rows) {
            reader[name](...args);
        }
        reader.read(root);
        const steps = reader.steps(),
            [, , instance, module] = steps.find(([word]) => word === "found");
        const [, id] = steps.find(([word]) => word === "item");
        reader.site(id, instance, module, "f");
        reader.link(join(root, "out"));
        assert.equal(reader.steps()[0][3], "../src/a%3F%23.js");
        if (change === file) {
            const processFile = fileURLToPath(new URL("../../command/reader-process.mjs", import.meta.url));
            const child = spawn(process.execPath, [processFile, "3"], {
                stdio: ["ignore", "ignore", "inherit", "pipe"],
                timeout: 15000,
            });
            const closed = once(child, "close"),
                channel = child.stdio[3];
            const input = createInterface({ input: channel }),
                reply = once(input, "line");
            channel.write(JSON.stringify(["read", root, rows]) + "\n");
            const [line] = await reply;
            channel.end();
            assert.deepEqual(await closed, [0, null]);
            assert.deepEqual(JSON.parse(line).steps, steps);
        }
        await writeFile(change, (change === file ? source : declaration) + "\n");
        reader.link(join(root, "out"));
        assert.equal(reader.steps()[0][0], "refuse");
    }
});

test("explicit JavaScript sources use an importable package path only for the selected installation", async context => {
    const root = await mkdtemp(join(tmpdir(), "js-installed-"));
    context.after(() => rm(root, { recursive: true, force: true }));
    for (const directory of [root, join(root, "child")]) {
        const home = join(directory, "node_modules/pkg"),
            file = join(home, "tool.js");
        await mkdir(home, { recursive: true });
        await writeFile(join(home, "package.json"), JSON.stringify({ name: "pkg", version: "1.0.0", type: "module" }));
        await writeFile(file, "export function f() {}");
        await writeFile(join(home, "tool.d.ts"), "export function f(): void;");
        const reader = new Reader();
        reader.use("pkg", home, "./tool.js", file);
        reader.name("f");
        reader.read(root);
        const [, , instance, module] = reader.steps().find(([word]) => word === "found");
        const [, id] = reader.steps().find(([word]) => word === "item");
        reader.site(id, instance, module, "f");
        reader.link(join(root, "out"));
        assert.equal(reader.steps()[0][3], directory === root ? "pkg/tool.js" : "../child/node_modules/pkg/tool.js");
    }
});
