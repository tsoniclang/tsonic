// Usage: node launcher/archives.mjs SNAPSHOT JS_INSTALL MOJO_INSTALL RUNTIME_LIB NOTICE_DIR [CSHARP_INSTALL|-] [RUST_INSTALL|-]
// Usage: node launcher/archives.mjs --combine LINUX_PACKAGES DARWIN_PACKAGES NEW_DIRECTORY
// SNAPSHOT contains tsonic, libs and the backend and provider sources for each selected target.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { hosts, machine, suffix, targets } from "./program.mjs";
import { archiveName, binaryLicense, distribution, includeDistribution, libraries, packageNames, readInventory, stageBackend, stageBinary, verifyDistribution } from "./release.mjs";

function combine(inputs, output) {
    const { version } = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8"));
    const combined = new Map();
    for (const [index, host] of hosts.entries()) {
        const rows = readInventory(realpathSync(inputs[index]), version, packageNames([host]));
        for (const [name, entry] of rows) {
            const earlier = combined.get(name);
            if (earlier) {
                assert.equal(entry.row, earlier.row, name);
                assert.ok(readFileSync(entry.path).equals(readFileSync(earlier.path)), name);
            } else combined.set(name, entry);
        }
    }
    const expected = packageNames(hosts);
    assert.deepEqual([...combined.keys()].sort(), expected.sort());
    mkdirSync(output);
    const destination = join(output, "packages");
    mkdirSync(destination);
    for (const { path } of combined.values()) copyFileSync(path, join(destination, basename(path)));
    const rows = expected.map(name => combined.get(name).row);
    writeFileSync(join(output, "sizes.tsv"), rows.join("\n") + "\n");
    readInventory(destination, version, expected);
    console.log(combined.size, "distinct local archives in", destination);
}

if (process.argv[2] === "--combine") {
    assert.equal(process.argv.length, hosts.length + 4, "Expected both package directories and a fresh destination");
    combine(process.argv.slice(3, -1), resolve(process.argv.at(-1)));
    process.exit(0);
}

// A dash for one installation prepares a trial with only the available backend.
// Optional C# and Rust paths each contain bin/tsonic-<target>, LICENSE and
// NOTICE-dotnet.txt or NOTICE-rust.txt. C# supplies share/tsonic-csharp. Rust supplies the
// staged runtime crate with its generated pattern reader under runtime/.
assert.ok(process.argv.length <= 9, "Unexpected installation arguments");
const [cs, rs] = process.argv.slice(7).map(path => path === "-" ? null : realpathSync(path));
const inputs = process.argv.slice(2,7).map((path, index) =>
    path === "-" && index > 0 ? null : realpathSync(path));
assert.equal(inputs.length, 5, "Expected snapshot, JS and Mojo installs, platform library and notices directories");
const [root, js, mojo, library, notices] = inputs;
assert.ok(js || mojo || cs || rs, "Expected at least one native installation");
const host = machine();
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
const env = { PATH: process.env.PATH, HOME: homedir(), LC_ALL: "C", npm_config_cache: join(work, "npm-cache"), npm_config_update_notifier: "false" };
const release = js || mojo ? distribution(library, notices, root) : null;
const run = (cwd, file, args) => execFileSync(file, args, { cwd, env, encoding: "utf8", maxBuffer: 16 << 20 });

function searchPaths(folder, executable) {
    const load = run(folder, "otool", ["-l", executable]);
    return [...load.matchAll(/cmd LC_RPATH\s+cmdsize \d+\s+path (.+) \(offset \d+\)/g)].map(row => row[1]);
}

const local = "@executable_path/../lib";
const minimums = new Map();

function checkMachO(folder, file) {
    assert.equal(run(folder, "lipo", ["-archs", file]).trim(), "arm64", file);
    run(folder, "codesign", ["--verify", "--strict", file]);
    const commands = run(folder, "otool", ["-l", file]);
    const platform = /cmd LC_BUILD_VERSION\s+cmdsize \d+\s+platform (?:1|macos)\s+minos ([\d.]+)\s/i;
    const minimum = platform.exec(commands)?.[1];
    assert.ok(minimum, "Missing macOS LC_BUILD_VERSION for " + file);
    return minimum;
}

function relocate(folder, executable) {
    if (host.os === "darwin") {
        const paths = searchPaths(folder, executable);
        assert.equal(paths.length, 1);
        assert.ok(paths[0].startsWith("/"), paths[0]);
        run(folder, "install_name_tool", ["-rpath", paths[0], local, executable]);
        run(folder, "codesign", ["--force", "--sign", "-", "--timestamp=none", executable]);
    } else {
        run(folder, "patchelf", ["--set-rpath", "$ORIGIN/../lib", executable]);
        assert.equal(run(folder, "patchelf", ["--print-rpath", executable]).trim(), "$ORIGIN/../lib");
    }
}

// Runtime sources must match the snapshot. A reader is generated separately
// during each build. Only its declared outputs enter the package.
function runtimeSources(key, input) {
    const rust = key === "rust";
    const project = join(root, "tsonic-" + key, rust ? "runtime" : "src/runtime");
    const names = files(project).filter(file => file.endsWith(rust ? ".rs" : ".cs"));
    if (rust) names.push("Cargo.toml");
    for (const file of names) {
        assert.ok(readFileSync(join(project, file)).equals(readFileSync(join(input, file))), file);
    }
    if (rust) {
        const cargo = readFileSync(join(input, "Cargo.toml"), "utf8");
        const section = cargo.split(/^\[package\]\s*$/m)[1]?.split(/^\[/m)[0];
        assert.match(section, /^name\s*=\s*"tsonic_runtime"\s*$/m);
        assert.equal(section.match(/^version\s*=\s*"([^"]+)"/m)?.[1], version);
        names.push("pattern_reader.rs");
    } else {
        const list = "reader/files.txt";
        const used = readFileSync(join(input, list), "utf8").trim().split(/\r?\n/);
        assert.ok(used.includes("reader/Bridge.cs") && used.includes("reader/Exports.cs"), list);
        for (const file of used) {
            if (/^reader\/[\w.-]+\.cs$/.test(file)) names.push(file);
            else assert.ok(names.includes(file), file);
        }
        names.push(list);
    }
    assert.equal(new Set(names).size, names.length, key);
    for (const file of names) assert.ok(readFileSync(join(input, file)).length, file);
    return names;
}

function copyRuntime(key, input, output) {
    for (const file of runtimeSources(key, input)) {
        const target = join(output, file);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(join(input, file), target);
    }
}

function nativeStage(key, installation) {
    const program = "tsonic-" + key;
    assert.equal(manifest(join(root, program)).version, version);
    const backend = join(work, key), binary = join(work, key + "-" + suffix(host));
    stageBackend(backend, key, version);
    const path = join("bin", program);
    mkdirSync(join(binary, "bin"), {recursive:true});
    copyFileSync(join(installation, path), join(binary, path));
    if (key === "rust") {
        const crate = join(installation, "runtime");
        copyRuntime(key, crate, join(backend, "runtime"));
        const data = manifest(backend);
        data.files.push("runtime");
        writeFileSync(join(backend, "package.json"), JSON.stringify(data, null, 2) + "\n");
    } else {
        const share = join("share", program);
        assert.equal(readFileSync(join(installation, share, "version"), "utf8").trim(), version);
        copyRuntime(key, join(installation, share, "runtime"), join(binary, share, "runtime"));
        copyFileSync(join(installation, share, "version"), join(binary, share, "version"));
    }
    for (const file of ["LICENSE", key === "rust" ? "NOTICE-rust.txt" : "NOTICE-dotnet.txt"]) {
        assert.ok(readFileSync(join(installation,file),"utf8").trim());
        copyFileSync(join(installation,file), join(binary,file));
    }
    copyFileSync(join(root, "tsonic/spec/LICENSE.md"), join(binary, "NOTICE-frontend.md"));
    stageBinary(binary, key, version, host);
    const descriptions = join(launcher, "readmes", key);
    copyFileSync(join(descriptions,"backend.md"), join(backend,"README.md"));
    copyFileSync(join(descriptions,suffix(host) + ".md"), join(binary,"README.md"));
    return [backend, binary];
}

function stage(key, project, installation) {
    const source = join(root, project);
    assert.equal(manifest(source).version, version);
    const backend = join(work, key), binary = join(work, key + "-" + suffix(host));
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
    includeDistribution(binary, release, source, join(root, "tsonic"));
    relocate(binary, executable);
    stageBinary(binary, key, version, host);
    const descriptions = join(launcher, "readmes", basename(manifest(backend).name));
    copyFileSync(join(descriptions, "backend.md"), join(backend, "README.md"));
    copyFileSync(join(descriptions, suffix(host) + ".md"), join(binary, "README.md"));
    return [backend, binary];
}

// Use the provider's own pinned preparation. A clean tree prevents stale
// untracked files from being carried into the package. Reuse only tarballs.
function prepareRust(source) {
    const stage = join(work, "http2"), script = "native/prepare.mjs";
    mkdirSync(join(stage, "native"), { recursive: true });
    copyFileSync(join(source, script), join(stage, script));
    const cache = join(source, ".temp/native");
    if (existsSync(cache)) {
        mkdirSync(join(stage, ".temp/native"), { recursive: true });
        for (const file of readdirSync(cache).filter(name => /^nghttp2-[\d.]+\.tar\.gz$/.test(name))) {
            copyFileSync(join(cache, file), join(stage, ".temp/native", file));
        }
    }
    run(stage, process.execPath, [script]);
    const tree = join(stage, "native/nghttp2");
    assert.deepEqual(readdirSync(tree).sort(), ["COPYING", "lib"]);
    for (const path of ["COPYING", "lib/includes/nghttp2/nghttp2.h", "lib/nghttp2_session.c"]) {
        assert.ok(readFileSync(join(tree, path)).length, path);
    }
    return tree;
}

// The provider checks source pins, binary digests and architectures. Use
// its release manifest to count the assets independently of the pack list.
function csharpFiles(name) {
    const node = name === "@tsonic/node-csharp";
    const releases = json(join(root, "node-csharp/native/releases.json"));
    const entries = [basename(name) + ".csproj", "docs/differences.md"];
    for (const part of node ? ["c-ares", "nghttp2"] : ["openssl"]) {
        const release = releases.find(row => row.name === part);
        entries.push("licenses/" + part + ".txt");
        for (const rid of node ? ["linux-x64", "osx-arm64"] : ["osx-arm64"]) {
            assert.ok(release?.[rid], part + " " + rid);
            const file = "runtimes/" + rid + "/native/" + release[rid];
            entries.push(file, file + ".json");
        }
    }
    return entries;
}

function libraryFiles(source, data) {
    const entries = files(join(source, "src")).map(name => "src/" + name);
    const provider = ["@tsonic/node-csharp", "@tsonic/globals-csharp"].includes(data.name);
    if (provider) entries.push(...csharpFiles(data.name));
    else {
        for (const item of data.files) {
            if (["src", "types", "tsonic.json"].includes(item)) continue;
            if (data.name === "@tsonic/node-rust" && ["build.rs", "native/nghttp2"].includes(item)) continue;
            if (item === "docs/differences.md" && /^(node|globals)-/.test(basename(data.name))) {
                entries.push(item);
                continue;
            }
            assert.match(item, /^(pixi\.toml|Cargo\.toml|[a-z-]+\.csproj)$/);
            entries.push(item);
        }
    }
    if (data.name === "@tsonic/node-rust") {
        const lib = "native/nghttp2/lib";
        entries.push("build.rs", "native/nghttp2/COPYING", ...files(join(source, lib)).map(path => lib + "/" + path));
    }
    for (const name of files(join(source, "types"))) entries.push("types/" + name);
    return ["README.md", "tsonic.json", ...entries];
}

// Generate declarations in the staging copy. Neither npm nor the editor
// generator needs write access to a provider checkout.
function stageLibrary(path) {
    const source = join(root, path), data = manifest(source);
    assert.equal(data.name, "@tsonic/" + basename(path));
    if (path.endsWith("-csharp")) run(source, process.execPath, ["test/package.mjs"]);
    const http2 = path === "node-rust" ? prepareRust(source) : null;
    const folder = join(work, "libraries", basename(path));
    mkdirSync(folder, { recursive: true });
    for (const name of ["package.json", "LICENSE", "README.md", ...data.files]) {
        const input = http2 && name === "native/nghttp2" ? http2 : join(source, name);
        cpSync(input, join(folder, name), { recursive: true });
    }
    run(folder, process.execPath, [join(root, "tsonic/scripts/editor.mjs"), folder]);
    const declarations = files(join(folder, "types"));
    assert.ok(declarations.length > 0 && declarations.every(file => file.endsWith(".d.ts")), path);
    data.files.push("types");
    if (declarations.includes("index.d.ts")) data.types = "./types/index.d.ts";
    writeFileSync(join(folder, "package.json"), JSON.stringify(data, null, 2) + "\n");
    return folder;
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
    assert.doesNotMatch(path, /\.(mojopkg|mojoc)$/);
    assert.doesNotMatch(path, /(^|\/)(\.temp|\.analysis|tests?|\.git)(\/|$)|\.test\./);
    const bytes = readFileSync(join(folder, path));
    assert.equal(bytes.length, file.size, path);
    for (const prefix of [homedir() + "/", "/tmp/claude-", "/.worktrees/", root + "/"]) {
        assert.ok(!bytes.includes(prefix), "Local path in " + path);
    }
}

function files(directory) {
    return readdirSync(directory, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => relative(directory, join(entry.parentPath, entry.name)));
}

// Require precisely the runtime sources shipped by the installer. The pattern
// reader is generated from the shared compiler, so only its filename is fixed.
function binaryFiles(source, folder, program) {
    if (program === "tsonic-csharp" || program === "tsonic-rust") {
        const names = ["bin/" + program, "NOTICE-frontend.md", "README.md"];
        if (program === "tsonic-rust") return names.concat("NOTICE-rust.txt");
        const prefix = "share/tsonic-csharp/";
        const runtime = runtimeSources("csharp", join(folder, prefix, "runtime"));
        return names.concat("NOTICE-dotnet.txt", prefix + "version", runtime.map(f => prefix + "runtime/" + f));
    }
    const base = "share/" + program + "/";
    const expected = ["NOTICE-frontend.md", "README.md", "bin/" + program, base + "version", ...release.keys()];
    const project = join(root, program);
    function same(path, original) {
        assert.ok(readFileSync(join(folder, path)).equals(readFileSync(original)), path);
        expected.push(path);
    }
    function moduleTree(directory, prefix, extension) {
        const at = join(project, directory);
        for (const path of files(at)) {
            if (path.endsWith(extension)) same(base + prefix + basename(path), join(at, path));
        }
    }
    if (program === "tsonic-mojo") {
        moduleTree("src/runtime", "mojo/tsonic_runtime/", ".mojo");
        expected.push(base + "mojo/tsonic_runtime/pattern_reader.mojo");
    } else {
        assert.equal(program, "tsonic-js");
        moduleTree("libraries", "libraries/", ".mjs");
        moduleTree("src/runtime", "runtime/", ".mjs");
        expected.push(base + "runtime/reader.mjs");
        for (const name of ["reader", "reader-process", "steps", "support"]) {
            const path = "command/" + name + ".mjs";
            same(base + path, join(project, path));
        }
        const reader = "node_modules/typescript/";
        assert.equal(manifest(join(source, reader)).version, manifest(project).dependencies.typescript);
        for (const name of files(join(source, reader))) same(reader + name, join(source, reader, name));
    }
    return expected;
}

function expectedFiles(source, folder, data) {
    const always = ["package.json", "LICENSE"];
    if (data.exports?.["./compiler"]) {
        return always.concat(binaryFiles(source, folder, basename(data.exports["./compiler"])));
    }
    if (source === launcher) {
        assert.equal(data.types, "./types/index.d.ts");
        return always.concat("README.md", "start.mjs", "program.mjs", "settings.mjs", "types/index.d.ts");
    }
    if (data.name === "@tsonic/rust") {
        const crate = runtimeSources("rust", join(folder, "runtime"));
        return always.concat("README.md", "program.mjs", crate.map(f => "runtime/" + f));
    }
    if (data.optionalDependencies) return always.concat("README.md", "program.mjs");
    return always.concat(libraryFiles(source, data));
}

function checkLinux(folder, program) {
    const links = run(folder, "ldd", [program]).split("\n");
    assert.ok(!links.some(line => line.includes("not found")), program);
    for (const path of release.keys()) {
        if (!path.startsWith("lib/")) continue;
        const file = basename(path);
        const line = links.find(line => line.trim().startsWith(file + " => "));
        assert.ok(line?.includes(" => /"), file);
        assert.equal(realpathSync(line.split(" => ")[1].split(" (")[0]), join(folder, "lib", file));
    }
}

function checkDarwin(folder, program) {
    assert.deepEqual(searchPaths(folder, program), [local]);
    const child = spawnSync(program, ["--version"], {
        cwd: folder, env: { ...env, DYLD_PRINT_LIBRARIES: "1" }, encoding: "utf8",
    });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    const lines = child.stderr.split("\n");
    const libraries = [...release.keys()].filter(path => path.startsWith("lib/")).map(path => join(folder, path));
    for (const file of libraries) {
        assert.ok(lines.some(line => line.startsWith("dyld[") && line.endsWith(" " + file)), file);
    }
    for (const file of libraries) {
        assert.equal(checkMachO(folder, file), "11.0", file);
    }
}

// A version response alone also succeeds with a bootstrap shell script.
function checkCommand(folder, program) {
    const bytes = readFileSync(program);
    assert.ok(statSync(program).mode & 0o111, program);
    if (host.os === "linux") {
        assert.equal(bytes.readUInt32BE(), 0x7f454c46, program);
        assert.equal(bytes[4], 2, program);
        assert.equal(bytes[5], 1, program);
        assert.equal(bytes.readUInt16LE(18), 62, program);
        const dynamic = run(folder, "readelf", ["-d", program]);
        if (dynamic.includes("(NEEDED)") && ["tsonic-rust", "tsonic-csharp"].includes(basename(program))) {
            const links = run(folder, "ldd", [program]);
            assert.doesNotMatch(links, /not found/);
        }
    } else {
        const minimum = checkMachO(folder, program);
        minimums.set(basename(program), minimum);
        if (["tsonic-js", "tsonic-mojo"].includes(basename(program))) assert.equal(minimum, "11.0", program);
        const linked = run(folder, "otool", ["-L", program]).split("\n").slice(1).filter(Boolean);
        for (const line of linked) assert.match(line.trim(), /^(\/usr\/lib\/|\/System\/Library\/|@rpath\/|@executable_path\/)/);
    }
    assert.equal(run(folder, program, ["--version"]).trim(), basename(program) + " " + version);
}

function checkRuntime(folder, data, names) {
    const program = resolve(folder, data.exports["./compiler"]);
    checkCommand(folder, program);
    if (["tsonic-csharp", "tsonic-rust"].includes(basename(program))) return;
    const hashes = verifyDistribution(folder, release);
    writeFileSync(join(work, basename(program) + ".runtime.json"), JSON.stringify(hashes, null, 2) + "\n");
    if (host.os === "darwin") checkDarwin(folder, program);
    else checkLinux(folder, program);
    if (basename(program) === "tsonic-js") {
        for (const file of ["LICENSE.txt", "ThirdPartyNoticeText.txt", "lib/typescript.js"]) {
            assert.ok(names.has("node_modules/typescript/" + file), file);
        }
    }
}

function archive(source) {
    const data = manifest(source);
    assert.equal(data.version, version, data.name);
    assert.ok(!data.private, data.name);
    assert.equal(data.license, data.exports?.["./compiler"] ? binaryLicense : "MIT", data.name);
    const preview = inventory(source, true), packed = inventory(source, false);
    assert.equal(packed.filename, archiveName(data.name, version));
    assert.deepEqual(packed.files, preview.files, data.name);
    assert.equal(packed.unpackedSize, preview.unpackedSize);
    const folder = join(work, packed.filename + ".contents");
    mkdirSync(folder);
    run(folder, "tar", ["-xzf", join(packages, packed.filename), "--strip-components=1"]);
    const names = new Set(packed.files.map(file => file.path));
    assert.deepEqual([...names].sort(), expectedFiles(source, folder, data).sort(), data.name);
    for (const file of packed.files) {
        inspect(file, folder);
        const original = readFileSync(join(source, file.path));
        assert.ok(original.equals(readFileSync(join(folder, file.path))), file.path);
    }
    if (data.exports?.["./compiler"]) checkRuntime(folder, data, names);
    const row = [data.name, data.version, packed.entryCount, packed.size, packed.unpackedSize, packed.integrity];
    console.log(row.slice(0, 5).join("\t"));
    return row.join("\t");
}

const sources = [launcher];
if (js) sources.push(...stage("js", "tsonic-js", js));
if (mojo) sources.push(...stage("mojo", "tsonic-mojo", mojo));
if (cs) sources.push(...nativeStage("csharp",cs));
if (rs) sources.push(...nativeStage("rust",rs));
const keys = [...targets.keys()].filter(key => ({ js, mojo, csharp: cs, rust: rs })[key]);
for (const name of libraries(keys)) sources.push(stageLibrary(name));
assert.deepEqual(sources.map(folder => manifest(folder).name).sort(), packageNames([host], keys).sort());
const rows = sources.map(archive);
if (host.os === "darwin") {
    assert.equal(minimums.size, keys.length);
    writeFileSync(join(work, "macos-minimums.json"), JSON.stringify(Object.fromEntries(minimums), null, 2) + "\n");
}
writeFileSync(join(work, "sizes.tsv"), rows.join("\n") + "\n");
readInventory(packages, version, packageNames([host], keys));
console.log(js && mojo && cs && rs ? "Host inventory" : "Partial trial", rows.length, "local archives in", packages);
