// Prepare local package directories. No install scripts or publication.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { hosts, machine, suffix, targets } from "../../../cli/launcher/src/program.mjs";

const launcher = resolve(import.meta.dirname, "../../../cli/launcher");

function base(target, version) {
    const name = targets.get(target);
    if (!name || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version)) {
        throw new Error("Expected a known target and an exact version.");
    }
    return { name, version, license: "MIT" };
}

function write(folder, data) {
    writeFileSync(join(folder, "package.json"), JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
}

export function stageBackend(folder, target, version) {
    const data = base(target, version);
    const optionalDependencies = Object.fromEntries(hosts.map(host => [data.name + "-" + suffix(host), version]));
    mkdirSync(folder);
    for (const name of ["program.mjs", "LICENSE"]) {
        copyFileSync(join(launcher, name === "program.mjs" ? "src" : "", name), join(folder, name));
    }
    const dependencies = { [commonPackage]: version };
    const runtime = {
        package: commonPackage,
        platform: platformPackage(target),
        failure: { module: "common:failure", factory: "makeReport" },
    };
    if (target === "csharp") {
        runtime.events = { module: "common:events/program", eventOwner: "eventOwner", offer: "offer" };
    }
    if (target !== "js") {
        runtime.broker = {
            module: "common:executor/broker",
            readyWhile: "readyWhile",
            handle: "handle",
            wake: "wake",
            wait: "wait",
            cancel: "cancel",
            shutdown: "shutdown",
            idle: "idle",
        };
    }
    if (target === "rust" || target === "mojo") {
        runtime.executor = {
            module: "common:executor/loop",
            enter: "enter",
            stop: "stop",
            port: "port",
            post: "post",
            run: "run",
            current: "current",
            subscribe: "subscribe",
            cancel: "cancel",
            microtask: "microtask",
            uncaught: "uncaught",
            worker: "worker",
        };
    }
    write(folder, {
        ...data,
        tsonic: { target, runtime },
        type: "module",
        exports: "./program.mjs",
        files: ["program.mjs"],
        dependencies,
        optionalDependencies,
    });
}

// The caller supplies a fresh installation tree with its executable, runtime and notices.
export function stageBinary(folder, target, version, host) {
    const data = base(target, version);
    if (!hosts.includes(host)) {
        throw new Error("Expected a supported host.");
    }
    const name = data.name + "-" + suffix(host),
        path = "bin/tsonic-" + target;
    chmodSync(join(folder, path), 0o755);
    const reader = join(folder, "node_modules/typescript/package.json");
    const bundled =
        target === "js" && existsSync(reader)
            ? {
                  dependencies: { typescript: JSON.parse(readFileSync(reader, "utf8")).version },
                  bundleDependencies: ["typescript"],
              }
            : {};
    write(folder, {
        ...data,
        ...bundled,
        name,
        license: binaryLicense,
        os: [host.os],
        cpu: [host.cpu],
        libc: host.libc ? [host.libc] : undefined,
        files: [path, "share", "lib", "NOTICE*"],
        exports: { "./compiler": "./" + path },
    });
}

const manifest = folder => JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));

export function files(directory) {
    return readdirSync(directory, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => relative(directory, join(entry.parentPath, entry.name)));
}

// Runtime sources must match the snapshot. Only declared build outputs
// join them in the package.
export function runtimeSources(key, source, input) {
    assert.ok(key === "rust" || key === "csharp");
    const rust = key === "rust";
    const project = join(source, "runtime");
    const names = files(project).filter(file => file.endsWith(rust ? ".rs" : ".cs"));
    if (rust) {
        names.push("Cargo.toml");
    } else {
        names.push("inspection/Fields.cs");
    }
    for (const file of names) {
        let expected = readFileSync(join(file === "inspection/Fields.cs" ? join(source, "reader") : project, file));
        if (rust && file === "lib.rs") {
            const { stagedRoot } = createRequire(import.meta.url)(resolve(source, "build/pattern-reader.mjs"));
            expected = Buffer.from(stagedRoot(expected.toString("utf8")));
        }
        assert.ok(expected.equals(readFileSync(join(input, file))), file);
    }
    if (rust) {
        const cargo = readFileSync(join(input, "Cargo.toml"), "utf8");
        const section = cargo.split(/^\[package\]\s*$/m)[1]?.split(/^\[/m)[0];
        assert.match(section, /^name\s*=\s*"tsonic_runtime"\s*$/m);
        assert.equal(section.match(/^version\s*=\s*"([^"]+)"/m)?.[1], manifest(source).version);
        names.push("pattern_reader.rs");
        assert.deepEqual(files(input).sort(), [...names].sort(), "Rust runtime files");
    } else {
        const list = "reader/files.txt";
        const used = readFileSync(join(input, list), "utf8").trim().split(/\r?\n/);
        assert.ok(used.includes("reader/Bridge.cs") && used.includes("reader/Exports.cs"), list);
        for (const file of used) {
            if (/^reader\/[\w.-]+\.cs$/.test(file)) {
                names.push(file);
            } else {
                assert.ok(names.includes(file), file);
            }
        }
        names.push(list, "inspection/Fields.dll");
    }
    assert.equal(new Set(names).size, names.length, key);
    for (const file of names) {
        assert.ok(readFileSync(join(input, file)).length, file);
    }
    return names;
}

function copyRuntime(key, source, input, output) {
    for (const file of runtimeSources(key, source, input)) {
        const target = join(output, file);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(join(input, file), target);
    }
}

// A complete snapshot and either target's local command use the same inventory.
export function stageNative(key, source, installation, notices, work) {
    assert.ok(key === "rust" || key === "csharp");
    const host = machine();
    const { version } = manifest(launcher);
    const program = "tsonic-" + key;
    assert.equal(manifest(source).version, version);
    const backend = join(work, key),
        binary = join(work, key + "-" + suffix(host));
    stageBackend(backend, key, version);
    const path = join("bin", program);
    mkdirSync(join(binary, "bin"), { recursive: true });
    copyFileSync(join(installation, path), join(binary, path));
    if (key === "rust") {
        const crate = join(installation, "runtime");
        copyRuntime(key, source, crate, join(backend, "runtime"));
        const data = manifest(backend);
        data.files.push("runtime");
        writeFileSync(join(backend, "package.json"), JSON.stringify(data, null, 2) + "\n");
    } else {
        const share = join("share", program);
        assert.equal(readFileSync(join(installation, share, "version"), "utf8").trim(), version);
        copyRuntime(key, source, join(installation, share, "runtime"), join(binary, share, "runtime"));
        copyFileSync(join(installation, share, "version"), join(binary, share, "version"));
    }
    for (const file of ["LICENSE", key === "rust" ? "NOTICE-rust.txt" : "NOTICE-dotnet.txt"]) {
        assert.ok(readFileSync(join(notices, file), "utf8").trim());
        copyFileSync(join(notices, file), join(binary, file));
    }
    copyFileSync(join(launcher, "../../compilers/shared/LICENSE.md"), join(binary, "NOTICE-frontend.md"));
    stageBinary(binary, key, version, host);
    const descriptions = join(launcher, "readmes", key);
    copyFileSync(join(descriptions, "backend.md"), join(backend, "README.md"));
    copyFileSync(join(descriptions, suffix(host) + ".md"), join(binary, "README.md"));
    return [backend, binary];
}

export function nativeArchives(key, source, args) {
    if (args.length !== 3) {
        throw new Error("Expected INSTALL NOTICES FRESH_DIRECTORY");
    }
    const [installation, notices, destination] = args.map(path => resolve(path));
    mkdirSync(destination);
    const folders = stageNative(key, source, installation, notices, destination);
    for (const folder of folders) {
        console.log(pack(folder, destination));
    }
}

// Make an archive from the exact file list used at installation.
export function stageLauncher(source, folder) {
    mkdirSync(folder, { recursive: true });
    for (const file of ["package.json", "README.md", "LICENSE"]) {
        copyFileSync(join(source, file), join(folder, file));
    }
    for (const file of ["start.mjs", "program.mjs", "settings.mjs"]) {
        copyFileSync(join(source, "src", file), join(folder, file));
    }
    mkdirSync(join(folder, "types"));
    copyFileSync(join(source, "types/index.d.ts"), join(folder, "types/index.d.ts"));
    return folder;
}

export function pack(source, destination) {
    if (source === launcher) {
        source = stageLauncher(source, join(destination, "launcher"));
    }
    const result = execFileSync(
        "npm",
        ["pack", "--ignore-scripts", "--offline", "--json", "--pack-destination", destination],
        {
            cwd: source,
            encoding: "utf8",
            maxBuffer: 16 * 1024 * 1024,
        },
    );
    return join(destination, JSON.parse(result)[0].filename);
}

export const binaryLicense = "SEE LICENSE IN LICENSE";
const runtime = ["KGENCompilerRTShared", "AsyncRTRuntimeGlobals", "MSupportGlobals", "LLVMSupport"];

const attribution =
    "This package contains Mojo runtime files by Modular Inc. under the terms in NOTICE-Modular-terms.txt, and Tsonic is neither a product of Modular nor endorsed by it.\n";
const license = `Tsonic's own code is licensed under the MIT License below.
The four shared libraries in lib and the parts of the Mojo runtime linked
into the executable remain subject to the Modular terms in NOTICE-Modular-terms.txt.
Third-party terms are reproduced in NOTICE-Modular-third-party.txt.
See NOTICE-frontend.md for the Tsonic frontend licence.

`;
const notices = [
    ["MAX_LICENSE", "NOTICE-Modular-terms.txt"],
    ["Third-Party-Notices", "NOTICE-Modular-third-party.txt"],
];
const digest = path => createHash("sha256").update(readFileSync(path)).digest("hex");

// Require the solver's own installation of mojo-compiler and the matching notice directory.
export function distribution(library, texts, snapshot) {
    const standard = readFileSync(join(snapshot, "compilers/mojo/reader/standard.ts"), "utf8");
    const pin = /export const pinned = "([^"]+)"/.exec(standard);
    assert.ok(pin, "Expected the Mojo version in reader/standard.ts");
    const folder = resolve(library, "..");
    assert.equal(resolve(folder, "lib"), library);
    assert.equal(resolve(folder, "info/licenses"), texts);
    const data = JSON.parse(readFileSync(join(folder, "info/index.json"), "utf8"));
    assert.equal(data.name, "mojo-compiler");
    assert.equal(data.version, pin[1]);
    const darwin = machine().os === "darwin";
    assert.equal(data.subdir, darwin ? "osx-arm64" : "linux-64");
    const files = new Map();
    for (const part of runtime) {
        const extension = darwin && part !== "AsyncRTRuntimeGlobals" ? ".dylib" : ".so";
        const file = "lib" + part + extension;
        files.set("lib/" + file, join(library, file));
    }
    for (const [original, name] of notices) {
        files.set(name, join(texts, original));
    }
    return files;
}

export function includeDistribution(binary, files, source, frontend) {
    mkdirSync(join(binary, "lib"));
    for (const [path, original] of files) {
        copyFileSync(original, join(binary, path));
    }
    copyFileSync(join(frontend, "LICENSE.md"), join(binary, "NOTICE-frontend.md"));
    writeFileSync(join(binary, "LICENSE"), license + readFileSync(join(source, "LICENSE"), "utf8"));
}

// Used on the extracted tarball and again on the files npm installs.
export function verifyDistribution(binary, files) {
    const text = file => readFileSync(join(binary, file), "utf8");
    assert.equal(JSON.parse(text("package.json")).license, binaryLicense);
    assert.ok(text("LICENSE").startsWith(license + "MIT License"));
    assert.ok(text("NOTICE-frontend.md").includes("MIT License"));
    assert.ok(text("README.md").includes(attribution), "Expected the Modular attribution and disclaimer");
    const hashes = {};
    for (const [path, original] of files) {
        const expected = digest(original);
        assert.equal(digest(join(binary, path)), expected, path);
        hashes[path] = expected;
    }
    return hashes;
}

// The release inventory and both offline installations use the same package names.
export function providerSuffix(key) {
    assert.ok(targets.has(key), "Unknown target " + key);
    return key === "js" ? "js" : "native";
}

export const platformPackage = key => "@tsonic/platform-" + key;
const platformPackages = [...targets.keys()].map(platformPackage);
export const servicePackage = "@tsonic/service";
export const serviceTargets = ["csharp", "mojo"];
export const commonPackage = "@tsonic/common";
export const runtimePackages = [commonPackage, ...platformPackages, servicePackage];

const requiredFiles = new Map([
    [commonPackage, ["RFC7932-NOTICE.txt"]],
    [servicePackage, ["lib/linux", "lib/macos"]],
    ["@tsonic/node-js", ["node-types"]],
]);

function runtimeEdges(name, version) {
    if (name === commonPackage) {
        return Object.fromEntries(platformPackages.map(key => [key, version]));
    }
    if (serviceTargets.some(key => platformPackage(key) === name)) {
        return { [servicePackage]: version };
    }
    return {};
}

export function checkLibrary(path, manifest, settings, version) {
    const entries = libraryEntries(targets.keys());
    assert.ok(entries.has(path), path);
    assert.equal(manifest.name, entries.get(path));
    const name = manifest.name.slice("@tsonic/".length);
    assert.equal(manifest.version, version);
    const provider = /^(globals|node)-(js|native)$/.exec(name);
    if (provider) {
        assert.equal(settings.name, provider[1] === "node" ? "node:" : "js:");
        const expected = [...targets.keys()].filter(key => providerSuffix(key) === provider[2]);
        const given = Array.isArray(settings.targets) ? settings.targets : Object.keys(settings.targets);
        assert.deepEqual(given.toSorted(), expected.sort(), path);
    }
    const supplied = runtimePackages.includes(manifest.name);
    if (supplied) {
        const common = manifest.name === commonPackage;
        const service = manifest.name === servicePackage;
        assert.equal(settings.name, common ? "common:" : service ? "service:" : "platform:");
        const expected = common
            ? [...targets.keys()]
            : service
              ? [...serviceTargets]
              : [name.slice("platform-".length)];
        const given = Array.isArray(settings.targets) ? settings.targets : Object.keys(settings.targets);
        assert.deepEqual(given.toSorted(), expected.sort(), path);
        assert.deepEqual(settings.ambient ?? [], [], path);
    }
    const shipped = new Set(entries.values());
    for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
        for (const [dep, pin] of Object.entries(manifest[field] ?? {})) {
            assert.ok(shipped.has(dep) && dep !== manifest.name, path + " asks for " + dep);
            assert.equal(pin, version, dep);
        }
    }
    if (supplied) {
        assert.deepEqual(manifest.dependencies ?? {}, runtimeEdges(manifest.name, version), path);
        assert.deepEqual(manifest.peerDependencies ?? {}, {}, path);
        assert.deepEqual(manifest.optionalDependencies ?? {}, {}, path);
    }
    if (provider) {
        assert.equal(manifest.dependencies?.[commonPackage], version, path);
        for (const supplier of [...platformPackages, servicePackage]) {
            assert.equal(manifest.dependencies?.[supplier], undefined, path + " " + supplier);
        }
    }
    for (const field of ["bundledDependencies", "bundleDependencies", "overrides", "workspaces"]) {
        assert.ok(!Object.hasOwn(manifest, field), path + " declares " + field);
    }
    assert.ok(manifest.files.includes("src") && manifest.files.includes("tsonic.json"), path);
    assert.equal(new Set(manifest.files).size, manifest.files.length, path);
    const extra = requiredFiles.get(manifest.name) ?? [];
    for (const file of extra) {
        assert.ok(manifest.files.includes(file), path + " needs " + file);
    }
    for (const file of manifest.files) {
        assert.ok(
            ["src", "tsonic.json", "pixi.toml", "Cargo.toml", name + ".csproj"].includes(file) ||
                extra.includes(file) ||
                (provider && file === "docs/differences.md"),
            path + " has unexpected file " + file,
        );
    }
}

// Checkout paths are independent of the installed package names.
function libraryEntries(keys) {
    const entries = new Map([["libs/service", servicePackage]]);
    for (const key of targets.keys()) {
        entries.set("libs/platform/" + key, platformPackage(key));
    }
    entries.set("libs/common", commonPackage);
    for (const suffix of new Set([...keys].map(providerSuffix))) {
        entries.set("libs/modules/node/" + suffix, "@tsonic/node-" + suffix);
        entries.set("libs/modules/js/" + suffix, "@tsonic/globals-" + suffix);
    }
    for (const name of ["json", "simd", "gpu", "memory", "pointers"]) {
        entries.set("libs/packages/" + name, "@tsonic/" + name);
    }
    return entries;
}

export function libraries(keys) {
    return [...libraryEntries(keys).keys()];
}

export function packageNames(platforms, keys = [...targets.keys()]) {
    const shared = ["tsonic", ...libraryEntries(keys).values()];
    for (const key of keys) {
        const backend = targets.get(key);
        shared.push(backend, ...platforms.map(row => backend + "-" + suffix(row)));
    }
    return shared;
}

export function archiveName(name, version) {
    return name.replace(/^@/, "").replace("/", "-") + "-" + version + ".tgz";
}

// sizes.tsv belongs beside packages/. Recheck it whenever packages move
// between hosts and before reusing those archives for a clean installation.
export function readInventory(directory, version, expected) {
    const rows = readFileSync(resolve(directory, "../sizes.tsv"), "utf8").trimEnd().split("\n");
    assert.equal(rows.length, expected.length, directory);
    const files = new Map();
    for (const row of rows) {
        const [name, actual, count, size, unpacked, integrity] = row.split("\t");
        assert.ok(expected.includes(name) && !files.has(name), name);
        assert.equal(actual, version, name);
        assert.ok(Number(count) > 0 && Number(unpacked) > 0, name);
        const path = join(directory, archiveName(name, version));
        const bytes = readFileSync(path);
        assert.equal(bytes.length, Number(size), path);
        assert.equal("sha512-" + createHash("sha512").update(bytes).digest("base64"), integrity, path);
        files.set(name, { path, row });
    }
    assert.deepEqual(readdirSync(directory).sort(), expected.map(name => archiveName(name, version)).sort());
    return files;
}
