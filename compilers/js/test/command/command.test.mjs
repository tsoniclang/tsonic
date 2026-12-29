import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import * as api from "@tsonic/javascript";
import { command, installCommand } from "../support/project.mjs";
import { exported, named, planned, Reader } from "../../command/reader.mjs";
import { firstCommand, startText } from "../../build/first-command.mjs";

const shared = path => import(new URL("../../../cli/command/test/" + path, import.meta.resolve("@tsonic/host/build")));
const { checkContract, write } = await shared("contract.mjs");
const { launch } = await shared("cases.mjs");
await mkdir(".temp", { recursive: true });
const folder = await mkdtemp(resolve(".temp/command-")),
    program = join(folder, "program/start.mjs");
const parts = {
    exports: {
        "frontend/index.ts": ["checkSource"],
        "backend/test/command/main.ts": ["main"],
        "command/output/json.ts": ["quoted"],
    },
    further: ["test/command/main.ts"],
};
const entries = await firstCommand(api, join(folder, "program"), join(folder, "program"), parts);
await writeFile(program, startText(entries, "."));

await checkContract((cwd, words, options) => launch(process.execPath, [program], cwd, words, options), folder);

test("a compiler exception leaves the older output intact and asks for a report once", async () => {
    const copy = join(folder, "throwing"),
        at = join(folder, "previous");
    await cp(join(folder, "program"), copy, { recursive: true });
    const frontend = join(copy, entries.find(row => row.name === "checkSource").module);
    await cp(frontend, join(copy, "original.mjs"));
    await writeFile(
        frontend,
        'export * from "./original.mjs";\nexport function checkSource() { throw new Error("Test exception"); }\n',
    );
    await write(at, {
        "tsonic.json": '{ "main": "src/main.ts", "targets": ["x"] }',
        "src/main.ts": "export function main(): void {}\n",
        "out/x/.tsonic": "x\ntsonic-x 0.9.0\n",
        "out/x/old.txt": "old\n",
    });
    assert.deepEqual(await launch(process.execPath, [join(copy, "start.mjs")], at, ["build"]), {
        code: 3,
        output: "",
        errors: "The compiler failed. This is a compiler defect. Please report it at https://github.com/tsoniclang/tsonic/issues.\nTest exception\n",
    });
    assert.equal(await readFile(join(at, "out/x/.tsonic"), "utf8"), "x\ntsonic-x 0.9.0\n");
    assert.equal(await readFile(join(at, "out/x/old.txt"), "utf8"), "old\n");
});

test("the first build names the files of its library as Node finds them", async () => {
    const node = "node_modules/@tsonic/node-js",
        start = join(folder, "first"),
        named = "@tsonic/node-js/src/";
    // The library as a link, as a folder, and in a place where Node does not look.
    for (const [place, installed, from] of [
        ["link", "link", named],
        ["copy", "copy", named],
        ["none", "copy", "../../copy/node_modules/" + named],
    ]) {
        const at = join(start, place),
            library = join(start, installed, node);
        await mkdir(join(at, "node_modules/@tsonic"), { recursive: true });
        if (place === "link") {
            await symlink(resolve(node), library);
        }
        if (place === "copy") {
            // A developer checkout can contain test clients that link straight back to it. Install the files of the package.
            const { files } = JSON.parse(await readFile(join(node, "package.json"), "utf8"));
            for (const path of ["package.json", ...files]) {
                await cp(join(node, path), join(library, path), { recursive: true });
            }
        }
        // Above the last place there is the library of this repository.
        if (place === "none") {
            await write(at, { [node + "/package.json"]: '{ "name": "@tsonic/node-js", "version": "0.0.0" }' });
        }
        await firstCommand(api, at + "/out", at + "/out", { ...parts, installed: library });
        const { bindings } = JSON.parse(await readFile(join(at, "out/manifest.json"), "utf8"));
        const names = bindings.map(row => row.specifier).filter(name => name.includes("node-js/"));
        assert.ok(names.length > 0);
        const { resolve: found } = createRequire(join(at, "out/main.js"));
        for (const name of names) {
            assert.ok(name.startsWith(from), name);
            assert.equal(await realpath(found(name)), await realpath(join(library, "src", name.slice(from.length))));
        }
    }
});

test("the options of the process that builds do not decide the name of a native file", async () => {
    const at = join(folder, "conditions"),
        ways = { special: "./b.mjs", default: "./a.mjs" };
    await write(at, {
        "node_modules/acme/package.json": JSON.stringify({
            name: "acme",
            version: "1.0.0",
            exports: { "./a.mjs": ways, "./b.mjs": ways },
        }),
        "node_modules/acme/a.mjs": 'throw new Error("run");\n',
        "node_modules/acme/b.mjs": "",
        "ask.mjs": `import { named } from ${JSON.stringify(pathToFileURL(resolve("command/reader.mjs")).href)};
            console.log(named("out/js", ["a", "b"].map(name => "node_modules/acme/" + name + ".mjs")).join(" "));`,
    });
    const {
        code,
        output: out,
        errors: error,
    } = await launch(process.execPath, [join(at, "ask.mjs")], at, [], {
        before: ["--conditions=special"],
        env: { ...process.env, NODE_OPTIONS: "--conditions=special" },
    });
    assert.deepEqual({ code, out, error }, { code: 0, out: "acme/a.mjs ../../node_modules/acme/b.mjs\n", error: "" });
});

test("manifest text round trips every control character, quotes, backslashes and supplementary characters", async () => {
    const file = entries.find(row => row.name === "quoted").module;
    const { quoted } = await import(pathToFileURL(join(folder, "program", file)).href);
    const chars = Array.from({ length: 32 }, (_, i) => String.fromCodePoint(i));
    const value = ['"', "\\", ...chars, "🌱"].join("");
    const encoded = quoted(value);
    assert.equal(JSON.parse(encoded), value);
    for (const ch of chars) {
        assert.ok(!encoded.includes(ch));
    }
});

test("the command has no package dependencies when there is no package.json", async () => {
    const at = await mkdtemp(join(tmpdir(), "without-package-"));
    installCommand(at);
    await write(at, {
        "tsonic.json": '{ "main": "src/main.ts", "targets": ["js"] }',
        "src/main.ts": 'import { play } from "music";\nexport function main(): void { play(); }',
    });
    const result = await launch(process.execPath, [command], at, ["check"]);
    assert.equal(result.code, 1);
    assert.equal(result.output, "");
    assert.match(
        result.errors,
        /^src\/main\.ts:1:22 LINK07 "music" No installed library and no library of the target has this name\./,
    );
});

test("the reader keeps named namespace exports and escapes relative native paths without executing the module", async () => {
    const at = await mkdtemp(join(tmpdir(), "reader-")),
        file = join(at, "a?#.mjs");
    await write(at, {
        "shapes.mjs": "export const x = 1;",
        "a?#.mjs": 'export * as shapes from "./shapes.mjs"; throw new Error("executed");',
    });
    assert.deepEqual(exported(file), { names: ["shapes"], files: [file, join(await realpath(at), "shapes.mjs")] });
    assert.equal(planned(at, file), "./a%3F%23.mjs");
    assert.deepEqual(named(at, [file]), ["./a%3F%23.mjs"]);
    assert.throws(() => named(file, [file]), { code: "ENOTDIR" });
});

test("reading a missing package keeps the position numeric and rejects a read as text", () => {
    const reader = new Reader();
    reader.use("app", folder, "missing-for-the-reader-test");
    reader.name("unknown");
    reader.read(folder);
    assert.ok(reader.next());
    assert.equal(reader.word(), "missing");
    assert.equal(reader.number(0), 0);
    assert.throws(() => reader.text(0), /Expected a string at 0 of/);
    assert.equal(reader.next(), false);
});
