// node tests/release/starter.mjs PACKAGES js|mojo|rust|csharp|all [LOCK]
// "all" consumes the two-host inventory. Preserve its printed lock for the other host.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import {
    executable,
    hosts,
    installed,
    machine,
    runtimeDependency,
    runtimeFor,
    suffix,
    targets,
} from "../../cli/launcher/src/program.mjs";
import {
    archiveName,
    commonPackage,
    packageNames,
    platformPackage,
    providerSuffix,
    readInventory,
    runtimePackages,
    servicePackage,
    serviceTargets,
} from "../../tools/release/src/release.mjs";

const [directory, target, lock] = process.argv.slice(2);
const all = target === "all";
assert.ok(directory && (all || targets.has(target)), "Expected package directory and target or all");
const keys = all ? [...targets.keys()] : [target];
assert.ok(process.argv.length <= 5 && (all || !lock));
const archives = realpathSync(directory);
const version = JSON.parse(readFileSync(new URL("../../cli/launcher/package.json", import.meta.url))).version;
const host = machine(),
    platforms = all ? hosts : [host];
const work = mkdtempSync(join(tmpdir(), "tsonic-install-"));
console.log("Clean installation in", work);
const inputs = join(work, "packages");
mkdirSync(inputs);
const packages = packageNames(platforms, keys);
const optional = new Set(keys.flatMap(key => platforms.map(row => targets.get(key) + "-" + suffix(row))));
const dependencies = {},
    optionalDependencies = {},
    overrides = {};

function prepare() {
    if (all) {
        readInventory(archives, version, packages);
    }
    for (const name of packages) {
        const filename = archiveName(name, version);
        copyFileSync(join(archives, filename), join(inputs, filename));
        // The offline fixture redirects transitive dependencies to local archives.
        // The application must still resolve them through the actual package edges.
        const group = runtimePackages.includes(name)
            ? overrides
            : optional.has(name)
              ? optionalDependencies
              : dependencies;
        group[name] = "file:../packages/" + filename;
    }
}

function run(folder, program, ...args) {
    const env = {
        HOME: work,
        PATH: process.env.PATH,
        LC_ALL: "C",
        npm_config_cache: join(folder, ".npm"),
        npm_config_update_notifier: "false",
        npm_config_offline: "true",
        npm_config_ignore_scripts: "true",
    };
    return execFileSync(program, args, { cwd: folder, env, encoding: "utf8", maxBuffer: 16 << 20 });
}

function project(name) {
    const folder = join(work, name);
    mkdirSync(folder);
    const data = { name: "app", private: true, dependencies, optionalDependencies, overrides };
    writeFileSync(join(folder, "package.json"), JSON.stringify(data, null, 2) + "\n");
    return folder;
}

const npmFlags = ["--offline", "--ignore-scripts", "--include=optional", "--no-fund", "--no-audit"];

function prepareLock() {
    const folder = project("lock");
    const file = join(folder, "package-lock.json");
    if (lock) {
        copyFileSync(lock, file);
    } else {
        run(folder, "npm", "install", "--package-lock-only", ...npmFlags);
    }
    verifyLock(file);
    console.log("Shared lock", file);
    return file;
}

function verifyLock(file) {
    const { packages: entries } = JSON.parse(readFileSync(file, "utf8"));
    for (const [name, spec] of Object.entries({ ...dependencies, ...optionalDependencies, ...overrides })) {
        const entry = entries["node_modules/" + name];
        assert.equal(entry?.resolved, spec, name);
        assert.equal(entry.version, version, name);
    }
    assert.deepEqual(Object.keys(entries).sort(), ["", ...packages.map(name => "node_modules/" + name)].sort());
    for (const entry of Object.values(entries)) {
        if (entry.resolved) {
            assert.ok(entry.resolved.startsWith("file:../packages/"), entry.resolved);
        }
    }
}

function files(folder) {
    return readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => relative(folder, join(entry.parentPath, entry.name)))
        .sort();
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
        } else {
            verifyPackage(folder, name);
        }
    }
    const common = installed(folder, commonPackage);
    const service = installed(folder, servicePackage);
    for (const key of targets.keys()) {
        const name = platformPackage(key);
        const supplier = runtimeDependency(common, name, installed(folder, name));
        if (serviceTargets.includes(key)) {
            runtimeDependency(supplier, servicePackage, service);
        }
    }
    for (const name of packages) {
        if (optional.has(name)) {
            continue;
        }
        const owner = installed(folder, name);
        if (owner.data.dependencies?.[common.data.name] !== undefined) {
            runtimeDependency(owner, common.data.name, common);
        }
    }
    for (const key of keys) {
        const backend = installed(folder, targets.get(key));
        runtimeFor(backend, key, common);
        const table = Object.fromEntries(hosts.map(row => [targets.get(key) + "-" + suffix(row), version]));
        assert.deepEqual(backend.data.optionalDependencies, table);
        const binary = executable(backend, host);
        assert.equal(run(folder, binary, "--version").trim(), "tsonic-" + key + " " + version);
    }
}

// Exercise the installed modules under the actual ambient imports written by new.
const genericPrograms = {
    conditions: `import { condition } from "lang:comptime";
import { Copy } from "lang:capabilities";
type Holds<X, P extends condition> = X extends P ? int32 : string;
export function main(): void { const n: Holds<int32, Copy> = 1; }`,
    constructors: `import { typefn } from "lang:comptime";
class Box<T> {}
class App<F extends typefn<1> = Box> {}
function take(x: App<Box>): void {}
export function main(): void { take(new App()); }`,
    computation: `import { comptime } from "lang:comptime";
type Label<Text extends comptime<string>, X> = WithoutNull<X>;
type Empty<X> = X extends never ? int32 : string;
function retain<X>(input: X, value: WithoutNull<X>): void {}
export function main(): void {
    const n: Label<"m", int32 | null> = 1;
    const plain: WithoutNull<int32> = n;
    const none: Empty<WithoutNull<null>> = plain;
    const residual: WithoutNull<int32 | string | null> = "m";
    retain(n, plain);
}`,
    members: `import { Add } from "lang:capabilities";
interface Zero { zero(this: void): this; }
class Amount implements Zero { static zero(): Amount { return new Amount(); } }
function make<T extends Zero>(): T { return T.zero(); }
function twice<T extends Add>(x: T): T { return x + x; }
export function main(): void { const amount = make<Amount>(); const n = twice(4); }`,
};

function starter(folder, key) {
    const launcher = join(folder, "node_modules/.bin/tsonic");
    assert.equal(run(folder, launcher, "--version").trim(), "tsonic " + version);
    const first = run(folder, launcher, "new", key);
    const text = path => readFileSync(join(folder, path), "utf8");
    assert.deepEqual(JSON.parse(text("tsonic.json")), {
        main: "src/main.ts",
        targets: [key],
        autoImport: ["lang:defaults", "common:prelude"],
        slash: { module: "common:pattern", export: "literal" },
    });
    assert.equal(text("src/main.ts"), "export function main(): void {\n}\n");
    const options = JSON.parse(text("tsconfig.json")).compilerOptions;
    assert.deepEqual(options.moduleSuffixes, ["." + key, ""]);
    for (const [scheme, library] of [
        ["js", "globals"],
        ["node", "node"],
    ]) {
        const root = "./node_modules/@tsonic/" + library + "-" + providerSuffix(key);
        assert.deepEqual(options.paths[scheme + ":*"], [root + "/types/*", root + "/src/*"]);
    }
    if (key === "rust") {
        assert.ok(first.includes("cargo build --release"));
    }
    if (key === "csharp") {
        assert.ok(first.includes("dotnet build -c Release"));
    }
    const starterSource = text("src/main.ts");
    const file = join(folder, "src/main.ts");
    try {
        for (const [part, source] of Object.entries(genericPrograms)) {
            writeFileSync(file, source + "\n");
            assert.match(run(folder, launcher, "check", key), /Checked/, key + " " + part);
        }
    } finally {
        writeFileSync(file, starterSource);
    }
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
