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
import { kept, pin, unpack } from "../../bootstrap/archive.mjs";
import { packageFiles } from "../../bootstrap/tar.mjs";

// Include every kind of npm dependency, even when npm omits it on this host.
function checkDependencies(manifest, expected, file) {
    const fields = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies",
        "bundleDependencies", "bundledDependencies", "overrides", "workspaces"];
    const actual = Object.fromEntries(fields.filter(key => Object.hasOwn(manifest, key)).map(key => [key, manifest[key]]));
    assert.deepEqual(actual, expected, file);
}

test("the shared compiler, launcher and build tools account for every npm dependency", async t => {
    const json = file => JSON.parse(readFileSync(file, "utf8"));
    const manifests = globSync("**/{package.json,package-lock.json,npm-shrinkwrap.json}", { exclude: ["dist", "node_modules"] });
    assert.deepEqual(manifests.sort(), ["launcher/package.json", "package-lock.json", "package.json"]);
    checkDependencies(json("launcher/package.json"), {}, "launcher");
    assert.equal(pin.package, "@tsonic/javascript");
    const archive = await readFile(process.env.TSONIC_BOOTSTRAP ?? kept);
    const files = packageFiles(gunzipSync(archive, { maxOutputLength: pin.tarBytes }), pin.modules, pin.files);
    checkDependencies(JSON.parse(files.get("package/package.json")), {}, pin.package);

    // These two open decisions concern declarations used only by tsc on test sources.
    const openDeclarations = { "@types/node": "25.9.1", "undici-types": "7.24.6" };
    for (const [name, version] of Object.entries(openDeclarations)) {
        t.diagnostic(`Open test declaration dependency: ${name}@${version}`);
        const folder = join("node_modules", name);
        const installed = json(join(folder, "package.json"));
        assert.equal(installed.name, name);
        assert.equal(installed.version, version);
        assert.deepEqual(installed.scripts ?? {}, {});
        const contents = await readdir(folder, { recursive: true, withFileTypes: true });
        assert.deepEqual(contents.filter(file => !file.isDirectory() && !file.name.endsWith(".d.ts"))
            .map(file => file.name).sort(), ["LICENSE", "README.md", "package.json"], name);
    }
    const tools = { typescript: "6.0.3", "@types/node": openDeclarations["@types/node"] };
    const versions = { ...tools, ...openDeclarations };
    const lock = json("package-lock.json");
    assert.equal(lock.lockfileVersion, 3);
    checkDependencies(json("package.json"), { devDependencies: tools }, "package.json");
    checkDependencies(lock.packages[""], { devDependencies: tools }, "package-lock.json");
    const paths = Object.keys(versions).map(name => "node_modules/" + name);
    assert.deepEqual(Object.keys(lock.packages).sort(), ["", ...paths.sort()]);
    for (const [name, version] of Object.entries(versions)) {
        const entry = lock.packages["node_modules/" + name];
        assert.equal(entry.dev, true, name);
        assert.equal(entry.name ?? name, name);
        assert.equal(entry.version, version, name);
        assert.equal(entry.resolved, `https://registry.npmjs.org/${name}/-/${basename(name)}-${version}.tgz`);
        const expected = name === "@types/node" ? { dependencies: { "undici-types": ">=7.24.0 <7.24.7" } } : {};
        checkDependencies(entry, expected, name);
    }

    // A hoisted package can resolve even when it is absent from this project's lock.
    for (const file of globSync("{bootstrap,launcher,scripts}/**/*.{js,mjs,cjs,ts,mts,cts}")) {
        const { importedFiles } = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
        for (const { fileName } of importedFiles) {
            if (isBuiltin(fileName) || (/^\.\.?\//.test(fileName) && !fileName.split("/").includes("node_modules"))) continue;
            assert.ok(file.startsWith("scripts/") && fileName === "typescript", file + " imports " + fileName);
        }
    }
});

test("a bootstrap failure never extracts files or changes the acquisition source", async t => {
    await mkdir(".temp", {recursive:true});
    const parent = await mkdtemp(".temp/bootstrap-refusal-");
    const output = join(parent, "output"), copy = join(parent, "copy/compiler.tgz");
    const previous = process.env.TSONIC_BOOTSTRAP;
    delete process.env.TSONIC_BOOTSTRAP;
    t.after(() => {
        if (previous === undefined) delete process.env.TSONIC_BOOTSTRAP;
        else process.env.TSONIC_BOOTSTRAP = previous;
    });
    const requested = [];
    const responses = [
        new Response(null, {status: 503}),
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
    await assert.rejects(unpack(output), {code: "ENOENT"});
    assert.deepEqual(requested, Array(4).fill(pin.url));
    assert.equal(existsSync(output), false);
});

test("the compiler is downloaded once, and a damaged copy is refused", async t => {
    await mkdir(".temp", {recursive:true});
    const parent = await mkdtemp(".temp/bootstrap-copy-"), output = join(parent, "output"), copy = join(parent, "copy/compiler.tgz");
    const bytes = await readFile(process.env.TSONIC_BOOTSTRAP ?? kept);
    const previous = process.env.TSONIC_BOOTSTRAP;
    delete process.env.TSONIC_BOOTSTRAP;
    t.after(() => { if (previous !== undefined) process.env.TSONIC_BOOTSTRAP = previous; });
    const answers = [() => { throw new TypeError("no network"); }, () => new Response(bytes)];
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
    await mkdir(".temp", {recursive:true});
    const cwd = await mkdtemp(".temp/bootstrap-build-");
    await cp("bootstrap", join(cwd,"bootstrap"), {recursive:true});
    await cp("scripts/build.mjs", join(cwd,"scripts/build.mjs"));
    const dist = join(cwd,"dist");
    await mkdir(dist);
    await writeFile(join(dist,"previous"), "known good");
    const path = join(cwd,"compiler.tgz");

    async function refuse(reason) {
        const run = spawnSync(process.execPath, ["scripts/build.mjs"], {
            cwd, env:{TSONIC_BOOTSTRAP:"compiler.tgz"}, encoding:"utf8", timeout:15000
        });
        assert.ifError(run.error);
        assert.equal(run.status, 1);
        assert.match(run.stderr, reason);
        assert.deepEqual(await readdir(dist), ["previous"]);
        assert.equal(await readFile(join(dist,"previous"), "utf8"), "known good");
        const work = await readdir(join(cwd,".temp"), {recursive:true});
        assert.equal(work.some(name => name.includes("compiler-")), false);
    }

    await refuse(/ENOENT/);
    await writeFile(path, Buffer.alloc(pin.archiveBytes));
    await refuse(/Unrecognized bootstrap tarball/);

    // Give the extra member a valid test-only pin so it reaches the path check.
    const extra = "package/dist/compiler/extra.mjs";
    await mkdir(join(cwd,"package/dist/compiler"), {recursive:true});
    await writeFile(join(cwd,extra), "unexpected");
    const tar = execFileSync("tar", ["--format=ustar", "-cf", "-", extra], {cwd});
    const tgz = gzipSync(tar);
    await writeFile(path, tgz);
    const integrity = "sha512-" + createHash("sha512").update(tgz).digest("base64");
    await writeFile(join(cwd,"bootstrap/lock.json"), JSON.stringify({
        ...pin, integrity, archiveBytes:tgz.length, tarBytes:tar.length
    }));
    await refuse(/Unexpected or duplicate npm path package\/dist\/compiler\/extra\.mjs/);
});
