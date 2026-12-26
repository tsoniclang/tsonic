// Usage: node launcher/archives.mjs SNAPSHOT JS_INSTALL MOJO_INSTALL RUNTIME_LIB NOTICE_DIR [CSHARP_INSTALL|-] [RUST_INSTALL|-]
// SNAPSHOT has tsonic, tsonic-js, tsonic-mojo, node-js, node-mojo, globals-js, globals-mojo and libs.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { machine, suffix } from "./program.mjs";
import { binaryLicense, distribution, includeDistribution, stageBackend, stageBinary, verifyDistribution } from "./release.mjs";

// A dash for one installation prepares a trial with only the available backend.
// Optional C# and Rust paths each contain bin/tsonic-<target>, LICENSE and
// NOTICE-dotnet.txt or NOTICE-rust.txt. C# supplies share/tsonic-csharp. Rust supplies the
// staged runtime crate with its generated pattern reader under runtime/.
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
        assert.ok(readFileSync(join(crate, "Cargo.toml"), "utf8").split("\n").includes('version = "' + version + '"'));
        assert.ok(readFileSync(join(crate, "pattern_reader.rs")).length);
        cpSync(crate, join(backend, "runtime"), {recursive:true});
        const data = manifest(backend);
        data.files.push("runtime");
        writeFileSync(join(backend, "package.json"), JSON.stringify(data, null, 2) + "\n");
    } else {
        const share = join("share", program);
        assert.equal(readFileSync(join(installation, share, "version"), "utf8").trim(), version);
        assert.ok(readFileSync(join(installation, share, "runtime/reader/Bridge.cs")).length);
        cpSync(join(installation, share), join(binary, share), {recursive:true});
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

// Generate declarations in the staging copy. Neither npm nor the editor
// generator needs write access to a provider checkout.
function stageLibrary(path) {
    const source = join(root, path), data = manifest(source);
    const folder = join(work, "libraries", basename(path));
    mkdirSync(folder, { recursive: true });
    for (const name of ["package.json", "LICENSE", "README.md", ...data.files]) {
        cpSync(join(source, name), join(folder, name), { recursive: true });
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
        return names.concat("NOTICE-dotnet.txt", files(join(source,"share")).map(f => "share/" + f));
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
        const crate = files(join(source,"runtime"));
        assert.ok(crate.every(f => f.endsWith(".rs") || f === "Cargo.toml"));
        return always.concat("README.md", "program.mjs", crate.map(f => "runtime/" + f));
    }
    if (data.optionalDependencies) return always.concat("README.md", "program.mjs");
    const names = files(join(source, "src")).map(name => "src/" + name);
    for (const item of data.files) {
        if (item === "src" || item === "types" || item === "tsonic.json") continue;
        if (item === "licenses" || item === "runtimes") {
            names.push(...files(join(source,item)).map(path => item + "/" + path));
        } else {
            if (item !== "docs/differences.md") assert.match(item, /^(pixi\.toml|Cargo\.toml|[a-z-]+\.csproj)$/);
            names.push(item);
        }
    }
    for (const name of files(join(source, "types"))) names.push("types/" + name);
    return always.concat("README.md", "tsonic.json", names);
}

function checkLinux(folder, program) {
    const links = run(folder, "ldd", [program]).split("\n");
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
    for (const file of [program, ...libraries]) {
        assert.equal(run(folder, "lipo", ["-archs", file]).trim(), "arm64", file);
        assert.match(run(folder, "otool", ["-l", file]), /cmd LC_BUILD_VERSION\s+cmdsize \d+\s+platform 1\s+minos 11\.0\s/, file);
        run(folder, "codesign", ["--verify", "--strict", file]);
    }
}

function checkRuntime(folder, data, names) {
    const program = resolve(folder, data.exports["./compiler"]);
    if (["tsonic-csharp","tsonic-rust"].includes(basename(program))) {
        assert.equal(run(folder,program,["--version"]).trim(),basename(program) + " " + version);
        return;
    }
    const hashes = verifyDistribution(folder, release);
    writeFileSync(join(work, basename(program) + ".runtime.json"), JSON.stringify(hashes, null, 2) + "\n");
    if (host.os === "darwin") checkDarwin(folder, program);
    else checkLinux(folder, program);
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
    assert.equal(data.license, data.exports?.["./compiler"] ? binaryLicense : "MIT", data.name);
    const preview = inventory(source, true), packed = inventory(source, false);
    assert.deepEqual(packed.files, preview.files, data.name);
    assert.equal(packed.unpackedSize, preview.unpackedSize);
    const folder = join(work, packed.filename + ".contents");
    mkdirSync(folder);
    run(folder, "tar", ["-xzf", join(packages, packed.filename), "--strip-components=1"]);
    const names = new Set(packed.files.map(file => file.path));
    assert.deepEqual([...names].sort(), expectedFiles(source, folder, data).sort(), data.name);
    for (const file of packed.files) inspect(file, folder);
    assert.ok(readFileSync(join(folder, "README.md")).equals(readFileSync(join(source, "README.md"))), data.name);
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
for (const name of [
    ...(cs ? ["node-csharp","globals-csharp"] : []),
    ...(rs ? ["node-rust","globals-rust"] : []),
    ...(js ? ["node-js", "globals-js"] : []),
    ...(mojo ? ["node-mojo", "globals-mojo"] : []), "libs/json",
    "libs/simd", "libs/gpu", "libs/memory", "libs/pointers",
]) {
    if (name.endsWith("-csharp")) run(join(root,name), process.execPath, ["test/package.mjs"]);
    sources.push(stageLibrary(name));
}
const rows = sources.map(archive);
writeFileSync(join(work, "sizes.tsv"), rows.join("\n") + "\n");
console.log(js && mojo && cs && rs ? "Release" : "Partial trial", rows.length, "local archives in", packages);
