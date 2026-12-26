// Usage: node launcher/archives.mjs SNAPSHOT JS_INSTALL MOJO_INSTALL RUNTIME_LIB NOTICE_DIR
// SNAPSHOT has tsonic, tsonic-js, tsonic-mojo, node-js, node-mojo, globals-js, globals-mojo and libs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { machine, suffix } from "./program.mjs";
import { stageBackend, stageBinary } from "./release.mjs";

// A dash for one installation prepares a trial with only the available backend.
const inputs = process.argv.slice(2).map((path, index) =>
    path === "-" && (index === 1 || index === 2) ? null : realpathSync(path));
assert.equal(inputs.length, 5, "Expected snapshot, JS and Mojo installs, platform library and notices directories");
const [root, js, mojo, library, notices] = inputs;
assert.ok(js || mojo, "Expected at least one native installation");
const host = machine();
assert.equal(suffix(host), "linux-x64");
const launcher = join(root, "tsonic/launcher");
const json = path => JSON.parse(readFileSync(path, "utf8"));
const manifest = folder => json(join(folder, "package.json"));
const { version } = manifest(launcher);
const cache = join(root, ".temp");
mkdirSync(cache, { recursive: true });
const work = mkdtempSync(join(cache, "npm-"));
console.log(work);
const packages = join(work, "packages");
mkdirSync(packages);
const env = { PATH: process.env.PATH, HOME: homedir(), LC_ALL: "C" };
const runtime = ["KGENCompilerRTShared", "AsyncRTRuntimeGlobals", "MSupportGlobals", "LLVMSupport"];
const run = (cwd, file, args) => execFileSync(file, args, { cwd, env, encoding: "utf8", maxBuffer: 16 << 20 });
const copy = (source, folder, name) => copyFileSync(source, join(folder, name));

function stage(key, project, installation) {
    const source = join(root, project);
    assert.equal(manifest(source).version, version);
    const backend = join(work, key), binary = join(work, key + "-linux-x64");
    stageBackend(backend, key, version);
    const program = "tsonic-" + key, executable = join(binary, "bin", program);
    const share = join(installation, "share", program);
    assert.equal(readFileSync(join(share, "version"), "utf8").trim(), version);
    mkdirSync(join(binary, "bin"), { recursive: true });
    copyFileSync(join(installation, "bin", program), executable);
    cpSync(share, join(binary, "share", program), {
        recursive: true, dereference: true, filter: path => basename(path) !== "node_modules",
    });
    if (key === "js") {
        cpSync(join(share, "node_modules/typescript"), join(binary, "node_modules/typescript"), { recursive: true });
    }
    const lib = join(binary, "lib");
    mkdirSync(lib);
    for (const part of runtime) {
        const file = "lib" + part + ".so";
        copy(join(library, file), lib, file);
    }
    run(binary, "patchelf", ["--set-rpath", "$ORIGIN/../lib", executable]);
    assert.equal(run(binary, "patchelf", ["--print-rpath", executable]).trim(), "$ORIGIN/../lib");
    copy(join(source, "LICENSE"), binary, "LICENSE");
    copy(join(root, "tsonic/spec/LICENSE.md"), binary, "NOTICE-frontend.md");
    copy(join(notices, "MAX_LICENSE"), binary, "NOTICE-Modular-terms.txt");
    copy(join(notices, "Third-Party-Notices"), binary, "NOTICE-Modular-third-party.txt");
    stageBinary(binary, key, version, host);
    return [backend, binary];
}

function inventory(source, dry) {
    const args = ["pack", "--ignore-scripts", "--offline", "--json", "--pack-destination", packages];
    if (dry) args.push("--dry-run");
    const [row] = JSON.parse(run(source, "npm", args));
    const kind = dry ? "dry" : "pack";
    writeFileSync(join(work, row.filename + "." + kind + ".json"), JSON.stringify(row, null, 2) + "\n");
    return row;
}

function inspect(file, folder) {
    const path = file.path;
    assert.doesNotMatch(path, /(^|\/)(\.temp|\.analysis|tests?|\.git)(\/|$)|\.test\./);
    const bytes = readFileSync(join(folder, path));
    assert.equal(bytes.length, file.size, path);
    for (const prefix of [homedir() + "/", "/tmp/claude-", "/.worktrees/", root + "/"]) {
        assert.ok(!bytes.includes(prefix), "Local path in " + path);
    }
}

function checkRuntime(folder, data, names) {
    const program = resolve(folder, data.exports["./compiler"]);
    const links = run(folder, "ldd", [program]).split("\n");
    for (const part of runtime) {
        const file = "lib" + part + ".so";
        const line = links.find(line => line.trim().startsWith(file + " => "));
        assert.ok(line?.includes(" => /"), file);
        assert.equal(realpathSync(line.split(" => ")[1].split(" (")[0]), join(folder, "lib", file));
    }
    for (const file of ["NOTICE-frontend.md", "NOTICE-Modular-terms.txt", "NOTICE-Modular-third-party.txt"]) assert.ok(names.has(file));
    if (basename(program) === "tsonic-js") {
        for (const file of ["LICENSE.txt", "ThirdPartyNoticeText.txt", "lib/typescript.js"]) {
            assert.ok(names.has("node_modules/typescript/" + file), file);
        }
    }
    assert.equal(run(folder, program, ["--version"]).trim(), basename(program) + " " + version);
}

function archive(source) {
    const data = manifest(source);
    assert.equal(data.version, version, data.name);
    assert.equal(data.license, "MIT", data.name);
    const preview = inventory(source, true), packed = inventory(source, false);
    assert.deepEqual(packed.files, preview.files, data.name);
    assert.equal(packed.unpackedSize, preview.unpackedSize);
    const folder = join(work, packed.filename + ".contents");
    mkdirSync(folder);
    run(folder, "tar", ["-xzf", join(packages, packed.filename), "--strip-components=1"]);
    const names = new Set(packed.files.map(file => file.path));
    assert.ok(names.has("LICENSE"), data.name);
    for (const file of packed.files) inspect(file, folder);
    if (data.exports?.["./compiler"]) checkRuntime(folder, data, names);
    const row = [data.name, data.version, packed.entryCount, packed.size, packed.unpackedSize, packed.integrity];
    console.log(row.slice(0, 5).join("\t"));
    return row.join("\t");
}

const sources = [launcher];
if (js) sources.push(...stage("js", "tsonic-js", js));
if (mojo) sources.push(...stage("mojo", "tsonic-mojo", mojo));
for (const name of ["node-js", "globals-js", "node-mojo", "globals-mojo", "libs/json", "libs/gpu"]) {
    sources.push(join(root, name));
}
const rows = sources.map(archive);
writeFileSync(join(work, "sizes.tsv"), rows.join("\n") + "\n");
console.log(js && mojo ? "Release" : "Single-backend trial", rows.length, "local archives in", packages);
