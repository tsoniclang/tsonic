import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, readlink, rename, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { test } from "node:test";
import { commandPackage } from "../../build/command-package.mjs";
import { startText } from "../../build/first-command.mjs";
import { command } from "../support/project.mjs";

const shared = path => import(new URL("../../../cli/command/test/" + path, import.meta.resolve("@tsonic/host/build")));
const { launch } = await shared("cases.mjs");
const { treeOf } = await shared("tree.mjs");

// Compare raw bytes including maps. Record links without following them.
async function generation(root) {
    const files = new Map(),
        links = new Map(),
        folders = new Set();
    for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
        const path = join(entry.parentPath, entry.name),
            name = relative(root, path);
        if (entry.isSymbolicLink()) {
            links.set(name, await readlink(path));
        } else if (entry.isDirectory()) {
            folders.add(name);
        } else {
            files.set(name, await readFile(path));
        }
    }
    return { files, links, folders };
}

function compare(first, next) {
    assert.deepEqual(next.folders, first.folders);
    assert.deepEqual(next.links, first.links);
    assert.deepEqual([...next.files.keys()].sort(), [...first.files.keys()].sort());
    for (const [name, bytes] of next.files) {
        assert.ok(bytes.equals(first.files.get(name)), name);
    }
}

async function compareInstalled(first) {
    // The package has the same modules. Its build writes no maps, and it names the native files and the sources of its library
    // from another folder. With the names of these sources the numbers of a tag can change.
    const plain = text =>
        text
            .replace(/^\/\/# sourceMappingURL=.*\n/m, "")
            .replace(/^(import .* from) "(?:\.\.\/.*|\.\/platform\.mjs)";$/gm, '$1 "native";')
            .replace(/^const site = .*node-js.*$/m, "const site = library;")
            .replace(/\btag(: | === )\d+/g, "tag$1n");
    const modules = [...first.keys()].sort().filter(path => /^module\d+\.mjs$/.test(path)),
        installed = await treeOf("dist/compiler");
    assert.deepEqual(
        Object.keys(installed).filter(path => /^module\d+\.mjs$/.test(path)),
        modules,
    );
    assert.deepEqual(
        modules.filter(path => plain(installed[path]) !== plain(first.get(path).toString())),
        [],
    );
}

test(
    "both JavaScript generations reproduce the bootstrap files",
    { skip: process.env.TSONIC_SELF !== "1" },
    async context => {
        await mkdir(".temp", { recursive: true });
        const root = await mkdtemp(resolve(".temp/self-")),
            out = join(root, "out"),
            made = join(out, "js");
        await commandPackage(root);
        async function build(executable, ...prefix) {
            const result = await launch(executable, prefix, root, ["build"], { timeout: 5 * 60_000 });
            assert.deepEqual(result, { code: 0, output: "Wrote out/js\n", errors: "" });
            return generation(made);
        }
        const first = await build(process.execPath, command);
        assert.ok(first.files.size > 500);
        // Relative paths still work when the previous result moves beside the next output.
        for (const name of ["first", "second"]) {
            await rename(made, join(out, name));
            const { exports: entries } = JSON.parse(await readFile(join(out, name, "manifest.json"), "utf8"));
            const entry = join(out, name + ".mjs");
            await writeFile(entry, startText(entries, "./" + name));
            compare(first, await build(process.execPath, entry));
        }
        if (process.env.TSONIC_JS_NATIVE) {
            await rename(made, join(out, "third"));
            compare(first, await build(process.env.TSONIC_JS_NATIVE));
        }
        await compareInstalled(first.files);
        let bytes = 0;
        for (const file of first.files.values()) {
            bytes += file.length;
        }
        context.diagnostic(first.files.size + " files, " + bytes + " bytes, " + first.links.size + " links");
    },
);
