import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, globSync, readFileSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { isBuiltin } from "node:module";
import { basename, join } from "node:path";
import test from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import ts from "typescript";
import { loadCompiler, compilerEntries } from "../../bootstrap/load.mjs";
import { writeCompiler } from "../../bootstrap/emit.mjs";
import { separateProject } from "./inventory.ts";
import { kept, pin, unpack } from "../../bootstrap/archive.mjs";
import { packageFiles } from "../../bootstrap/tar.mjs";
import { clientImports } from "../../scripts/client-imports.mjs";

test("a compiler graph round trips nested module names and rejects escaping paths", async () => {
    const root = await mkdtemp(join(".temp", "module-graph-"));
    const entry = (module, name) => ({ module, name, result: "Direct", parameters: [] });
    const exports = [entry("pkg/one/leaf.mjs", "first"), entry("pkg/two/leaf.mjs", "second")];
    const files = exports.map(({ module, name }, i) => ({
        path: module,
        text: "export function " + name + "() {return " + i + "}",
    }));
    const directory = join(root, "compiler");
    await writeCompiler(directory, { project: { files, bindings: [], exports } }, { files: [] });
    const api = await loadCompiler(directory);
    assert.equal(api.first(), 0);
    assert.equal(api.second(), 1);
    assert.equal(compilerEntries([entry("module24.mjs", "seed")]).length, 1);
    for (const path of [
        "a/../../x.mjs",
        "/x.mjs",
        "a/./x.mjs",
        "a//x.mjs",
        "a\\b/x.mjs",
        "D:/x.mjs",
        "a/b.ts",
        "platform/x.mjs",
        "a/\0x.mjs",
    ]) {
        assert.throws(() => compilerEntries([entry(path, "bad")]), /Invalid compiler export/);
    }
});

test("client imports come only from module declarations", () => {
    const bytes = Buffer.from(`
        // import "./comment.js"
        import type { Id } from '@base/identity/id';
        import "./setup.js";
        import { text }
            from
            "./value.js";
        const prompt = 'from "./example.js"';
        const form = contract ? "Interface" : "Class";
        export { text };
        export type { Label } from "./labels.js";
        export * from "./other.js";
    `);
    assert.deepEqual(clientImports("example.ts", bytes), [
        "@base/identity/id",
        "./setup.js",
        "./value.js",
        "./labels.js",
        "./other.js",
    ]);
});

// Include every kind of npm dependency, even when npm omits it on this host.
function checkDependencies(manifest, expected, file) {
    const fields = [
        "dependencies",
        "devDependencies",
        "optionalDependencies",
        "peerDependencies",
        "bundleDependencies",
        "bundledDependencies",
        "overrides",
        "workspaces",
    ];
    const actual = Object.fromEntries(
        fields.filter(key => Object.hasOwn(manifest, key)).map(key => [key, manifest[key]]),
    );
    assert.deepEqual(actual, expected, file);
}

function manifests(cwd) {
    return globSync("**/{package.json,package-lock.json,npm-shrinkwrap.json}", {
        cwd,
        exclude: ["**/dist", "**/node_modules", "**/.temp", "**/.analysis"],
    })
        .filter(file => !separateProject(file))
        .sort();
}

test("only independent project roots leave the shared manifest inventory", async () => {
    await mkdir(".temp", { recursive: true });
    const root = await mkdtemp(".temp/manifests-");
    const shared = ["libs-extra", "src/libs", "compilers/jsx", "compilers/new", "test/compilers/js"];
    for (const folder of [...shared, "libs/common", "compilers/js", "compilers/rust/test"]) {
        await mkdir(join(root, folder), { recursive: true });
        await writeFile(join(root, folder, "package.json"), "{}");
    }
    assert.deepEqual(manifests(root), shared.map(folder => join(folder, "package.json")).sort());
});

test("the shared compiler, launcher and build tools account for every npm dependency", async () => {
    const json = file => JSON.parse(readFileSync(file, "utf8"));
    const repository = join(import.meta.dirname, "../../../..");
    assert.deepEqual(manifests(repository), [
        "cli/launcher/package.json",
        "compilers/shared/package-lock.json",
        "compilers/shared/package.json",
        "package-lock.json",
        "package.json",
        "tools/bridge/examples/outside/package.json",
        "tools/bridge/package.json",
    ]);
    const format = {
        "@typescript-eslint/parser": "8.77.0",
        eslint: "10.17.0",
        prettier: "3.10.3",
        typescript: "6.0.3",
    };
    const rootLock = json("../../package-lock.json");
    assert.equal(rootLock.lockfileVersion, 3);
    checkDependencies(json("../../package.json"), { devDependencies: format }, "root");
    checkDependencies(rootLock.packages[""], { devDependencies: format }, "root lock");
    for (const [name, version] of Object.entries(format)) {
        assert.equal(rootLock.packages["node_modules/" + name].version, version, name);
    }
    for (const [path, entry] of Object.entries(rootLock.packages)) {
        if (path !== "") {
            assert.equal(entry.dev, true, path);
        }
    }
    checkDependencies(json("../../cli/launcher/package.json"), {}, "launcher");
    checkDependencies(
        json("../../tools/bridge/package.json"),
        { devDependencies: { "@tsonic/host": "file:../../compilers/shared" } },
        "bridge",
    );
    checkDependencies(
        json("../../tools/bridge/examples/outside/package.json"),
        { dependencies: { "@tsonic/rust": "0.3.0" } },
        "bridge example",
    );
    assert.equal(pin.package, "@tsonic/javascript");
    const archive = await readFile(process.env.TSONIC_BOOTSTRAP ?? kept);
    const files = packageFiles(gunzipSync(archive, { maxOutputLength: pin.tarBytes }), pin.modules, pin.files);
    checkDependencies(JSON.parse(files.get("package/package.json")), {}, pin.package);

    const tools = { typescript: "6.0.3" };
    const lock = json("package-lock.json");
    assert.equal(lock.lockfileVersion, 3);
    checkDependencies(json("package.json"), { devDependencies: tools }, "package.json");
    checkDependencies(lock.packages[""], { devDependencies: tools }, "package-lock.json");
    const paths = Object.keys(tools).map(name => "node_modules/" + name);
    assert.deepEqual(Object.keys(lock.packages).sort(), ["", ...paths.sort()]);
    for (const [name, version] of Object.entries(tools)) {
        const entry = lock.packages["node_modules/" + name];
        assert.equal(entry.dev, true, name);
        assert.equal(entry.name ?? name, name);
        assert.equal(entry.version, version, name);
        assert.equal(entry.resolved, `https://registry.npmjs.org/${name}/-/${basename(name)}-${version}.tgz`);
        checkDependencies(entry, {}, name);
    }

    // A hoisted package can resolve even when it is absent from this project's lock.
    for (const file of globSync(
        "{compilers/shared/bootstrap,compilers/shared/scripts,cli/launcher,tools/release/src,tests/handbook,tests/release}/**/*.{js,mjs,cjs,ts,mts,cts}",
        { cwd: repository },
    )) {
        const { importedFiles } = ts.preProcessFile(readFileSync(join(repository, file), "utf8"), true, true);
        for (const { fileName } of importedFiles) {
            if (isBuiltin(fileName) || (/^\.\.?\//.test(fileName) && !fileName.split("/").includes("node_modules"))) {
                continue;
            }
            assert.ok(
                file.startsWith("compilers/shared/scripts/") && fileName === "typescript",
                file + " imports " + fileName,
            );
        }
    }
});

test("a bootstrap failure never extracts files or changes the acquisition source", async t => {
    await mkdir(".temp", { recursive: true });
    const parent = await mkdtemp(".temp/bootstrap-refusal-");
    const output = join(parent, "output"),
        copy = join(parent, "copy/compiler.tgz");
    const previous = process.env.TSONIC_BOOTSTRAP;
    delete process.env.TSONIC_BOOTSTRAP;
    t.after(() => {
        if (previous === undefined) {
            delete process.env.TSONIC_BOOTSTRAP;
        } else {
            process.env.TSONIC_BOOTSTRAP = previous;
        }
    });
    const requested = [];
    const responses = [
        new Response(null, { status: 503 }),
        new Response(new Uint8Array(1)),
        new Response(new Uint8Array(pin.archiveBytes + 1)),
        new Response(new Uint8Array(pin.archiveBytes)),
    ];
    t.mock.method(globalThis, "fetch", async url => {
        requested.push(url);
        return responses.shift();
    });
    for (const reason of [/HTTP 503/, /Incomplete bootstrap/, /Oversized bootstrap/, /Unrecognized bootstrap/]) {
        await assert.rejects(unpack(output, undefined, copy), reason);
        assert.equal(existsSync(output) || existsSync(copy), false);
    }
    process.env.TSONIC_BOOTSTRAP = join(parent, "absent");
    await assert.rejects(unpack(output), { code: "ENOENT" });
    assert.deepEqual(requested, Array(4).fill(pin.url));
    assert.equal(existsSync(output), false);
});

test("the compiler is downloaded once, and a damaged copy is refused", async t => {
    await mkdir(".temp", { recursive: true });
    const parent = await mkdtemp(".temp/bootstrap-copy-"),
        output = join(parent, "output"),
        copy = join(parent, "copy/compiler.tgz");
    const bytes = await readFile(process.env.TSONIC_BOOTSTRAP ?? kept);
    const previous = process.env.TSONIC_BOOTSTRAP;
    delete process.env.TSONIC_BOOTSTRAP;
    t.after(() => {
        if (previous !== undefined) {
            process.env.TSONIC_BOOTSTRAP = previous;
        }
    });
    const answers = [
        () => {
            throw new TypeError("no network");
        },
        () => new Response(bytes),
    ];
    const fetched = t.mock.method(globalThis, "fetch", async () => answers.shift()());
    await assert.rejects(unpack(output, undefined, copy), /TSONIC_BOOTSTRAP can name a copy/);
    await unpack(output, undefined, copy);
    await unpack(output, undefined, copy);
    assert.equal(fetched.mock.callCount(), 2);
    assert.deepEqual(await readdir(join(parent, "copy")), ["compiler.tgz"]);
    assert.deepEqual(await readFile(copy), bytes);
    await writeFile(copy, Buffer.alloc(pin.archiveBytes));
    await assert.rejects(unpack(output, undefined, copy), /Unrecognized bootstrap tarball/);
    assert.equal(fetched.mock.callCount(), 2);
});

test("local npm failures preserve the previous distribution before any extraction", async () => {
    await mkdir(".temp", { recursive: true });
    const cwd = await mkdtemp(".temp/bootstrap-build-");
    await cp("bootstrap", join(cwd, "bootstrap"), { recursive: true });
    await cp("scripts/build.mjs", join(cwd, "scripts/build.mjs"));
    const dist = join(cwd, "dist");
    await mkdir(dist);
    await writeFile(join(dist, "previous"), "known good");
    const path = join(cwd, "compiler.tgz");

    async function refuse(reason) {
        const run = spawnSync(process.execPath, ["scripts/build.mjs"], {
            cwd,
            env: { TSONIC_BOOTSTRAP: "compiler.tgz" },
            encoding: "utf8",
            timeout: 15000,
        });
        assert.ifError(run.error);
        assert.equal(run.status, 1);
        assert.match(run.stderr, reason);
        assert.deepEqual(await readdir(dist), ["previous"]);
        assert.equal(await readFile(join(dist, "previous"), "utf8"), "known good");
        const work = await readdir(join(cwd, ".temp"), { recursive: true });
        assert.equal(
            work.some(name => name.includes("compiler-")),
            false,
        );
    }

    await refuse(/ENOENT/);
    await writeFile(path, Buffer.alloc(pin.archiveBytes));
    await refuse(/Unrecognized bootstrap tarball/);

    // Give the extra member a valid test-only pin so it reaches the path check.
    const extra = "package/dist/compiler/extra.mjs";
    await mkdir(join(cwd, "package/dist/compiler"), { recursive: true });
    await writeFile(join(cwd, extra), "unexpected");
    const tar = execFileSync("tar", ["--format=ustar", "-cf", "-", extra], { cwd });
    const tgz = gzipSync(tar);
    await writeFile(path, tgz);
    const integrity = "sha512-" + createHash("sha512").update(tgz).digest("base64");
    await writeFile(
        join(cwd, "bootstrap/lock.json"),
        JSON.stringify({
            ...pin,
            integrity,
            archiveBytes: tgz.length,
            tarBytes: tar.length,
        }),
    );
    await refuse(/Unexpected or duplicate npm path package\/dist\/compiler\/extra\.mjs/);
});
