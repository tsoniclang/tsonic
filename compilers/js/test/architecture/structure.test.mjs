import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import { posix } from "node:path";
import { test } from "node:test";
import { formats, targetSources } from "@tsonic/host/build";

// The rules are those of the frontend. The installed `@tsonic/host` is a link to its checkout.
const shared = name => import(new URL("../test/architecture/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ checkLength, checkStructure, checkTestImports, directUnits, inspect, relativeImports }, { unused }] =
    await Promise.all(["rules.ts", "unused.ts"].map(shared));

const { checkTargetReads } = await shared("target-reads.mjs");

test("all JavaScript compiler inputs read the checked program only through part 24", async () => {
    const sources = new Map();
    await targetSources(
        process.cwd(),
        (path, bytes) => sources.set(path, bytes.toString()),
        () => {},
    );
    for (const folder of ["command", "build", "reader"]) {
        for (const file of await filesOf(folder)) {
            if (/\.(ts|js|mjs|mts)$/.test(file)) {
                sources.set(file, await readFile(file, "utf8"));
            }
        }
    }
    for (const file of ["command/target.ts", "command/reader.mojo.ts", "reader/describe.mjs", "build/target.d.ts"]) {
        assert.ok(sources.has(file), file);
    }
    assert.ok(sources.has("src/index.ts"));
    assert.ok(sources.has(formats().source));
    checkTargetReads(sources);
});

// What the rows of a `Program` refer to.
const program = [
    "@program/",
    "@core/",
    "@types/",
    "@names/declarations/standard",
    "@source/project",
    "@source/external",
    "@source/facts",
    "@syntax/tokens/operators",
];
const general = ["@base/", "@platform/", "platform/format.ts"];
const backend = {
    folders: ["tree", "runtime", "printer", "layout", "selection", "emit", "project"],
    outside(source, target) {
        if (source.startsWith("runtime/")) {
            return target.startsWith("@base/") || target === "@platform/core";
        }
        if (target === "@syntax/tokens/characters") {
            return source.startsWith("printer/");
        }
        const printing = /^(tree|printer)\//.test(source);
        return (printing ? general : general.concat(program)).some(start => target.startsWith(start));
    },
    levels: [],
    choices: new Map([
        ["BinaryOperator", "tree/operator.ts"],
        ["UnaryOperator", "tree/operator.ts"],
        ["Keyword", "tree/literal.ts"],
        ["RuntimeFile", "runtime/catalog.ts"],
        ["Form", "layout/model/shape.ts"],
        ["Profile", "selection/options.ts"],
        ["LinkForm", "selection/library.ts"],
        ["LinkAccess", "selection/library.ts"],
        ["ConversionForm", "selection/conversion.ts"],
    ]),
};

test("a folder imports only from earlier ones, and nothing is declared without a use", async () => {
    const files = new Map();
    for (const path of await readdir("src", { recursive: true })) {
        if (path.endsWith(".ts")) {
            files.set(path.replaceAll("\\", "/"), await readFile("src/" + path, "utf8"));
        }
    }
    checkStructure(backend, files);
    for (const [file, code] of files) {
        if (!file.startsWith("runtime/")) {
            continue;
        }
        for (const [, all, names] of code.matchAll(/import (type )?\{([^}]+)\} from "@platform\/core"/g)) {
            for (const name of names.split(",")) {
                assert.match(
                    name.trim(),
                    all ? /^(ImplicitlyCopyable|mut|uint32)$/ : /^type (ImplicitlyCopyable|mut|uint32)$/,
                    file,
                );
            }
        }
    }
    assert.deepEqual(unused(files), []);
});

test("the rules refuse a later folder and a stage of the frontend that a program does not refer to", () => {
    const from = path => `import type { A } from "${path}";`;
    inspect(backend, "emit/a.ts", from("../selection/links.js") + from("@core/bodies/body"));
    for (const [file, path] of [
        ["selection/a.ts", "../emit/body.js"],
        ["printer/a.ts", "../layout/layout.js"],
        ["tree/a.ts", "@core/bodies/body"],
        ["tree/a.ts", "@syntax/tokens/characters"],
        ["runtime/a.ts", "@platform/list"],
        ["emit/a.ts", "@typing/bodies/check"],
        ["emit/a.ts", "@names/resolution/scopes"],
    ]) {
        assert.throws(() => inspect(backend, file, from(path)), /imports/);
    }
});

const layers = ["src", "command", "build", "examples", "reader", "runtime"];
const design = "design/hld/";
const names = text => [...text.matchAll(/`([^`]+)`/g)].map(match => match[1]);

async function filesOf(folder) {
    const rows = await readdir(folder, { recursive: true, withFileTypes: true });
    return rows.filter(row => row.isFile()).map(row => (row.parentPath + "/" + row.name).replaceAll("\\", "/"));
}

function checkFolders(files) {
    for (const file of files) {
        const folder = posix.dirname(file);
        assert.notEqual(folder, "test", file + " has no test subject");
        for (const part of folder.split("/")) {
            assert.ok(!["internal", "misc", "common", "helpers"].includes(part), "Missing subject in " + folder);
            if (part === "support") {
                assert.equal(folder, "test/support");
            }
        }
    }
    for (const [folder, entries] of directUnits(files)) {
        const words = new Map();
        for (const name of entries) {
            const word = name.split("-")[0];
            words.set(word, (words.get(word) ?? 0) + 1);
            assert.ok(words.get(word) < 3, folder + " needs a folder for " + word);
        }
    }
}

test("no written file has more than 1050 lines and each folder has one subject", async () => {
    const files = (await Promise.all([...layers, "test"].map(filesOf))).flat();
    checkFolders(files);
    for (const file of files) {
        if (/\.(ts|js|mjs|mts)$|^test\/programs\/corpus\/.*\.json$/.test(file)) {
            checkLength(file, await readFile(file, "utf8"));
        }
    }
    for (const ending of ["", "\n"]) {
        const lines = count => Array.from({ length: count }, () => "// one").join("\n") + ending;
        checkLength("a.ts", lines(1050));
        assert.throws(() => checkLength("a.ts", lines(1051)), /1051 lines/);
    }
    const twenty = Array.from({ length: 20 }, (_, i) => "src/a/value" + i + ".ts");
    checkFolders([...twenty, "src/a/value0.mjs", "src/a/value0.out"]);
    assert.throws(() => checkFolders([...twenty, "src/a/extra.ts"]), /src\/a has 21 units, limit 20/);
    assert.throws(() => checkFolders(["test/a.test.mjs"]), /test subject/);
    assert.throws(() => checkFolders(["src/helpers/a.ts"]), /Missing subject/);
    assert.throws(() => checkFolders(["a", "b", "c"].map(x => "test/model/loan-" + x + ".ts")), /folder for loan/);
});

function table(page, start) {
    const at = page.indexOf(start);
    assert.ok(at >= 0, "Missing table " + start);
    return page
        .slice(at)
        .split("\n\n")[0]
        .split("\n")
        .slice(2)
        .map(line => line.split(" | ").map(names));
}

function inventory(page) {
    return table(page, "| Module folder | Files in this folder |").flatMap(([[folder], files]) => {
        for (const file of files) {
            assert.equal(posix.dirname(file), folder, file);
        }
        return files;
    });
}

function layer(folder) {
    return folder.startsWith("src/") ? folder.split("/").slice(0, 2).join("/") : folder.split("/")[0];
}

function modulesOf(page, files, testFolders) {
    const modules = new Map();
    for (const [[folder], , allow, published, , [tests]] of table(page, "| Module folder | Owns |")) {
        assert.ok(!modules.has(folder), "Repeated module " + folder);
        assert.ok(testFolders.has(tests), folder + " names missing " + tests);
        for (const name of published) {
            assert.ok(files.has(folder + "/" + name), folder + " publishes missing " + name);
        }
        modules.set(folder, { allow, published });
    }
    assert.deepEqual(new Set([...files].map(file => posix.dirname(file))), new Set(modules.keys()));
    for (const [folder, { allow }] of modules) {
        for (const target of allow) {
            assert.ok(
                modules.has(target) && layer(target) === layer(folder),
                folder + " names invalid dependency " + target,
            );
        }
    }
    return modules;
}

function acyclic(edges) {
    const active = new Set(),
        complete = new Set();
    function visit(file) {
        assert.ok(!active.has(file), "Import cycle through " + file);
        if (complete.has(file)) {
            return;
        }
        active.add(file);
        for (const to of edges.get(file) ?? []) {
            visit(to);
        }
        active.delete(file);
        complete.add(file);
    }
    for (const file of edges.keys()) {
        visit(file);
    }
}

async function checkMap(files, modules) {
    const edges = new Map(),
        runtime = new Map();
    for (const file of files) {
        if (file.startsWith("runtime/") && file.endsWith(".mjs")) {
            assert.ok(!runtime.has(posix.basename(file)), "Duplicate runtime file " + file);
            runtime.set(posix.basename(file), file);
        }
    }
    const order = [...backend.folders.map(name => "src/" + name), "src", "reader", "command", "build"];
    for (const file of files) {
        if (!/\.(?:ts|mjs)$/.test(file)) {
            continue;
        }
        const source = posix.dirname(file),
            row = modules.get(source),
            imports = new Set();
        for (const name of relativeImports(file, await readFile(file, "utf8"))) {
            const path = posix.join(source, name);
            if (path === "src/platform/format.js" || path === "runtime/text/reader.mjs") {
                continue;
            }
            const target =
                runtime.has(posix.basename(file)) && file.startsWith("runtime/")
                    ? runtime.get(name.slice(2))
                    : [path, path.replace(/\.js$/, ".ts"), path + ".ts"].find(item => files.has(item));
            assert.ok(target, file + " imports absent " + name);
            imports.add(target);
            const other = posix.dirname(target);
            if (source === other) {
                continue;
            }
            assert.ok(
                modules.get(other).published.includes(posix.basename(target)),
                file + " imports private " + target,
            );
            if (layer(source) === layer(other)) {
                assert.ok(row.allow.includes(other), file + " imports " + other);
            } else {
                const before = order.indexOf(layer(other)),
                    here = order.indexOf(layer(source));
                assert.ok(before >= 0 && before < here && source !== "reader", file + " imports " + other);
            }
        }
        edges.set(file, imports);
    }
    acyclic(edges);
    acyclic(new Map([...modules].map(([folder, row]) => [folder, row.allow])));
}

test("the files and the module boundaries are the ones in the design", async () => {
    const page = await readFile(design + "01-output.md", "utf8");
    const files = (await Promise.all(layers.map(filesOf))).flat();
    execFileSync(
        process.execPath,
        [
            "../../tools/design/src/design.mjs",
            "generate",
            "--check",
            "--component",
            "js",
            ".:src,command",
            "design/lld",
        ],
        { timeout: 60_000 },
    );
    const other = files.filter(file => !/^(src|command)\/.*\.ts$/.test(file));
    assert.deepEqual(inventory(page).sort(), other.sort());
    const tests = new Set((await filesOf("test")).map(file => posix.dirname(file))),
        source = new Set(files);
    await checkMap(source, modulesOf(page, source, tests));
    assert.throws(
        () =>
            acyclic(
                new Map([
                    ["first", ["second"]],
                    ["second", ["first"]],
                ]),
            ),
        /Import cycle/,
    );
});

test("the design names every test file and no page names a test that is gone", async () => {
    const files = await filesOf("test");
    assert.deepEqual(inventory(await readFile(design + "08-tests.md", "utf8")).sort(), files.sort());
    checkTestImports(files, new Set([formats().source]));
    const seen = new Set(files);
    for (const page of (await filesOf("design")).filter(path => path.endsWith(".md"))) {
        const text = await readFile(page, "utf8");
        for (const [path] of text.matchAll(/(?:[.\w-]+\/)*\btest\/[\w/-]+\.test\.mjs\b/g)) {
            const file = path.startsWith(".") ? posix.join(posix.dirname(page), path) : path;
            const present = file.startsWith("../") ? (await stat(file)).isFile() : seen.has(file);
            assert.ok(present, page + " names " + path);
        }
    }
});
