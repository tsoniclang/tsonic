// Prepare local package directories. No install scripts or publication.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { hosts, machine, suffix, targets } from "./program.mjs";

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
    for (const name of ["program.mjs", "LICENSE"]) copyFileSync(join(import.meta.dirname, name), join(folder, name));
    write(folder, { ...data, type: "module", exports: "./program.mjs", files: ["program.mjs"], optionalDependencies });
}

// The caller supplies a fresh installation tree with its executable, runtime and notices.
export function stageBinary(folder, target, version, host) {
    const data = base(target, version);
    if (!hosts.includes(host)) throw new Error("Expected a supported host.");
    const name = data.name + "-" + suffix(host), path = "bin/tsonic-" + target;
    chmodSync(join(folder, path), 0o755);
    const reader = join(folder, "node_modules/typescript/package.json");
    const bundled = target === "js" && existsSync(reader) ? {
        dependencies: { typescript: JSON.parse(readFileSync(reader, "utf8")).version },
        bundleDependencies: ["typescript"],
    } : {};
    write(folder, {
        ...data, ...bundled, name, license: binaryLicense, os: [host.os], cpu: [host.cpu], libc: host.libc ? [host.libc] : undefined,
        files: [path, "share", "lib", "NOTICE*"], exports: { "./compiler": "./" + path },
    });
}

// Make an archive from the exact file list used at installation.
export function pack(source, destination) {
    const result = execFileSync("npm", ["pack", "--ignore-scripts", "--offline", "--json", "--pack-destination", destination], {
        cwd: source, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
    });
    return join(destination, JSON.parse(result)[0].filename);
}

export const binaryLicense = "SEE LICENSE IN LICENSE";
const runtime = ["KGENCompilerRTShared", "AsyncRTRuntimeGlobals", "MSupportGlobals", "LLVMSupport"];

const attribution = "This package contains Mojo runtime files by Modular Inc. under the terms in NOTICE-Modular-terms.txt, and Tsonic is neither a product of Modular nor endorsed by it.\n";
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
    const standard = readFileSync(join(snapshot, "tsonic-mojo/libraries/standard.ts"), "utf8");
    const pin = /export const pinned = "([^"]+)"/.exec(standard);
    assert.ok(pin, "Expected the Mojo version in libraries/standard.ts");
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
    for (const [original, name] of notices) files.set(name, join(texts, original));
    return files;
}

export function includeDistribution(binary, files, source, frontend) {
    mkdirSync(join(binary, "lib"));
    for (const [path, original] of files) copyFileSync(original, join(binary, path));
    copyFileSync(join(frontend, "spec/LICENSE.md"), join(binary, "NOTICE-frontend.md"));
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
export function libraries(keys) {
    return [...keys].flatMap(key => ["node-" + key, "globals-" + key])
        .concat("libs/json", "libs/simd", "libs/gpu", "libs/memory", "libs/pointers");
}

export function packageNames(platforms, keys = [...targets.keys()]) {
    const shared = ["tsonic", ...libraries(keys).map(path => "@tsonic/" + path.replace(/^libs\//, ""))];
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
