// node launcher/starter.mjs PACKAGES js|mojo|rust|csharp|all [NODE_TGZ UNDICI_TGZ [LOCK]]
// "all" consumes the two-host inventory. Preserve its printed lock for the other host.
// JavaScript requires local @types/node and undici-types archives in addition to Tsonic.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { executable, hosts, installed, machine, suffix, targets } from "./program.mjs";
import { archiveName, packageNames, readInventory } from "./release.mjs";

const [directory, target, node, undici, lock] = process.argv.slice(2);
const all = target === "all";
assert.ok(directory && (all || targets.has(target)), "Expected package directory and target or all");
const keys = all ? [...targets.keys()] : [target];
const js = keys.includes("js");
assert.ok(js ? node && undici : !node, "Pass the two local declaration archives only for JavaScript or all");
assert.ok(process.argv.length <= 7 && (all || !lock));
const archives = realpathSync(directory);
const version = JSON.parse(readFileSync(new URL("package.json", import.meta.url))).version;
const host = machine(), platforms = all ? hosts : [host];
const work = mkdtempSync(join(tmpdir(), "tsonic-install-"));
console.log("Clean installation in", work);
const inputs = join(work, "packages");
mkdirSync(inputs);
const common = js ? { "@types/node": node, "undici-types": undici } : {};
const packages = packageNames(platforms, keys);
const optional = new Set(keys.flatMap(key => platforms.map(row => targets.get(key) + "-" + suffix(row))));
const dependencies = {}, optionalDependencies = {};

function prepare() {
    if (all) readInventory(archives, version, packages);
    for (const name of packages) {
        const filename = archiveName(name, version);
        copyFileSync(join(archives, filename), join(inputs, filename));
        const group = optional.has(name) ? optionalDependencies : dependencies;
        group[name] = "file:../packages/" + filename;
    }
    for (const [name, path] of Object.entries(common)) {
        const filename = basename(name) + ".tgz";
        copyFileSync(path, join(inputs, filename));
        dependencies[name] = "file:../packages/" + filename;
    }
}

function run(folder, program, ...args) {
    const env = {
        HOME: work, PATH: process.env.PATH, LC_ALL: "C", npm_config_cache: join(folder, ".npm"),
        npm_config_update_notifier: "false", npm_config_offline: "true", npm_config_ignore_scripts: "true",
    };
    return execFileSync(program, args, { cwd: folder, env, encoding: "utf8", maxBuffer: 16 << 20 });
}

function project(name) {
    const folder = join(work, name);
    mkdirSync(folder);
    const data = { name: "app", private: true, dependencies, optionalDependencies };
    writeFileSync(join(folder, "package.json"), JSON.stringify(data, null, 2) + "\n");
    return folder;
}

const npmFlags = ["--offline", "--ignore-scripts", "--include=optional", "--no-fund", "--no-audit"];

function prepareLock() {
    const folder = project("lock");
    const file = join(folder, "package-lock.json");
    if (lock) copyFileSync(lock, file);
    else run(folder, "npm", "install", "--package-lock-only", ...npmFlags);
    verifyLock(file);
    console.log("Shared lock", file);
    return file;
}

function verifyLock(file) {
    const { packages: entries } = JSON.parse(readFileSync(file, "utf8"));
    for (const [name, spec] of Object.entries({ ...dependencies, ...optionalDependencies })) {
        const entry = entries["node_modules/" + name];
        assert.equal(entry?.resolved, spec, name);
        if (!Object.hasOwn(common, name)) assert.equal(entry.version, version, name);
    }
    for (const entry of Object.values(entries)) {
        if (entry.resolved) assert.ok(entry.resolved.startsWith("file:../packages/"), entry.resolved);
    }
}

function files(folder) {
    return readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => relative(folder, join(entry.parentPath, entry.name))).sort();
}

function verifyPackage(folder, name) {
    const path = join(folder, "node_modules", name);
    const filename = archiveName(name, version);
    const original = join(work, filename + ".contents");
    if (!existsSync(original)) {
        mkdirSync(original);
        run(original, "tar", "-xzf", join(inputs, filename), "--strip-components=1");
    }
    const data = JSON.parse(readFileSync(join(path, "package.json")));
    assert.equal(data.name, name);
    assert.equal(data.version, version);
    const expected = files(original);
    assert.deepEqual(files(path), expected, name);
    for (const file of expected) {
        assert.ok(readFileSync(join(path, file)).equals(readFileSync(join(original, file))), name + "/" + file);
    }
}

function verifyInstall(folder) {
    const native = new Set(keys.map(key => targets.get(key) + "-" + suffix(host)));
    for (const name of packages) {
        if (optional.has(name) && !native.has(name)) {
            assert.ok(!existsSync(join(folder, "node_modules", name)), name);
        } else verifyPackage(folder, name);
    }
    for (const name of Object.keys(common)) {
        assert.equal(installed(folder, name)?.data.name, name);
    }
    for (const key of keys) {
        const backend = installed(folder, targets.get(key));
        const table = Object.fromEntries(hosts.map(row => [targets.get(key) + "-" + suffix(row), version]));
        assert.deepEqual(backend.data.optionalDependencies, table);
        const binary = executable(backend, host);
        assert.equal(run(folder, binary, "--version").trim(), "tsonic-" + key + " " + version);
    }
}

function starter(folder, key) {
    const launcher = join(folder, "node_modules/.bin/tsonic");
    assert.equal(run(folder, launcher, "--version").trim(), "tsonic " + version);
    const first = run(folder, launcher, "new", key);
    const text = path => readFileSync(join(folder, path), "utf8");
    assert.deepEqual(JSON.parse(text("tsonic.json")), { main: "src/main.ts", targets: [key] });
    assert.equal(text("src/main.ts"), "export function main(): void {\n}\n");
    const options = JSON.parse(text("tsconfig.json")).compilerOptions;
    assert.deepEqual(options.moduleSuffixes, ["." + key, ""]);
    for (const [scheme, library] of [["js", "globals"], ["node", "node"]]) {
        assert.deepEqual(options.paths[scheme + ":*"], ["./node_modules/@tsonic/" + library + "-" + key + "/types/*"]);
    }
    if (key === "rust") assert.ok(first.includes("cargo build --release"));
    if (key === "csharp") assert.ok(first.includes("dotnet build -c Release"));
    console.log(key, folder);
}

prepare();
const shared = all ? prepareLock() : null;
for (const key of keys) {
    const folder = project(key);
    const file = join(folder, "package-lock.json");
    if (shared) {
        copyFileSync(shared, file);
        run(folder, "npm", "ci", ...npmFlags);
    } else {
        // A partial inventory lacks the other host's optional binary.
        run(folder, "npm", "install", ...npmFlags);
        verifyLock(file);
    }
    verifyInstall(folder);
    starter(folder, key);
}
