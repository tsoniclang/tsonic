import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    renameSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { hosts, machine, runtimeFor, select, suffix, targets } from "../src/program.mjs";
import {
    checkLibrary,
    libraries,
    packageNames,
    pack,
    runtimePackages,
    runtimeSources,
    stageBackend,
    stageBinary,
} from "../../../tools/release/src/release.mjs";

const work = realpathSync(mkdtempSync(join(tmpdir(), "tsonic launcher ")));
after(() => rmSync(work, { recursive: true }));
const launcher = join(import.meta.dirname, "..");
const read = file => readFileSync(file, "utf8");
const version = JSON.parse(read(join(launcher, "package.json"))).version;
const host = machine(),
    archive = pack(launcher, work);
const npm = (cwd, command, ...args) =>
    execFileSync("npm", [command, "--ignore-scripts", "--offline", "--no-audit", "--no-fund", ...args], {
        cwd,
        encoding: "utf8",
    });

test("native providers are staged once per release and cover all three targets", () => {
    const names = packageNames(hosts);
    assert.equal(names.length, 28);
    assert.equal(new Set(names).size, names.length);
    assert.equal(packageNames([host]).length, 24);
    assert.deepEqual(libraries(["rust", "mojo", "csharp"]), libraries(["mojo"]));
    for (const family of ["node", "globals"]) {
        const prefix = family === "globals" ? "js" : "node";
        const path = "libs/modules/" + prefix + "/native";
        const dependencies = { "@tsonic/common": version };
        const manifest = {
            name: "@tsonic/" + family + "-native",
            version,
            dependencies,
            files: ["src", "tsonic.json"],
        };
        const settings = { name: family === "node" ? "node:" : "js:", targets: ["mojo", "rust", "csharp"] };
        assert.ok(libraries(["rust"]).includes(path));
        assert.ok(!libraries(["js"]).includes(path));
        assert.ok(libraries(["js"]).includes("libs/modules/" + prefix + "/js"));
        checkLibrary(path, manifest, settings, version);
        const bad = changes => checkLibrary(path, { ...manifest, ...changes }, settings, version);
        assert.throws(() => bad({ dependencies: {} }));
        assert.throws(() => bad({ dependencies: { ...dependencies, "@tsonic/platform-rust": version } }));
        assert.throws(() => bad({ dependencies: { ...dependencies, "@tsonic/platform-js": version } }));
        assert.throws(() => bad({ dependencies: { other: version } }), /asks for/);
        assert.throws(() => bad({ files: [...manifest.files, "../other"] }), /unexpected file/);
        assert.throws(() => checkLibrary(path, manifest, { ...settings, targets: ["rust", "mojo"] }, version));
        assert.throws(() => checkLibrary(path, manifest, { ...settings, targets: ["rust", "mojo", "rust"] }, version));
    }
});

test("the service ships both systems once, and only node-js supplies Node declarations", () => {
    const files = ["src", "tsonic.json", "lib/linux", "lib/macos"];
    const service = { name: "@tsonic/service", version, files };
    const settings = { name: "service:", targets: ["mojo", "csharp"] };
    const check = (edits = {}, fields = {}) =>
        checkLibrary("libs/service", { ...service, ...edits }, { ...settings, ...fields }, version);
    check();
    for (const path of files) {
        assert.throws(() => check({ files: files.filter(item => item !== path) }));
    }
    assert.throws(() => check({ files: [...files, "selection"] }));
    assert.throws(() => check({ dependencies: { "@tsonic/common": version } }));
    assert.throws(() => check({}, { targets: ["mojo"] }));
    const provider = { name: "@tsonic/node-js", version, dependencies: { "@tsonic/common": version } };
    const node = list =>
        checkLibrary("libs/modules/node/js", { ...provider, files: list }, { name: "node:", targets: ["js"] }, version);
    node(["src", "tsonic.json", "node-types"]);
    assert.throws(() => node(["src", "tsonic.json"]), /node-types/);
    assert.throws(() => node(["src", "tsonic.json", "node-types", "lib/linux"]));
});

test("runtime dependencies are private and selected by target", () => {
    const suppliers = [...targets.keys()].map(key => "@tsonic/platform-" + key);
    assert.deepEqual(runtimePackages, ["@tsonic/common", ...suppliers, "@tsonic/service"]);
    const dependencies = Object.fromEntries(suppliers.map(name => [name, version]));
    const manifest = {
        name: "@tsonic/common",
        version,
        dependencies,
        files: ["src", "tsonic.json", "RFC7932-NOTICE.txt"],
    };
    const settings = { name: "common:", targets: [...targets.keys()] };
    checkLibrary("libs/common", manifest, settings, version);
    assert.throws(
        () => checkLibrary("libs/common", { ...manifest, files: manifest.files.slice(0, 2) }, settings, version),
        /NOTICE/,
    );
    for (const field of ["dependencies", "optionalDependencies", "peerDependencies"]) {
        const back = { ...manifest, [field]: { "@tsonic/platform-rust": version } };
        assert.throws(() => checkLibrary("libs/common", back, settings, version));
    }
    assert.throws(() =>
        checkLibrary("libs/common", { ...manifest, files: [...manifest.files, "contracts"] }, settings, version),
    );
    assert.throws(() => checkLibrary("libs/common", manifest, { ...settings, name: "platform:" }, version));
    for (const key of targets.keys()) {
        const path = "libs/platform/" + key;
        const service = key === "csharp" || key === "mojo";
        const edge = { "@tsonic/service": version };
        const supplier = {
            name: "@tsonic/platform-" + key,
            version,
            files: ["src", "tsonic.json"],
            dependencies: service ? edge : {},
        };
        assert.throws(() =>
            checkLibrary(
                path,
                { ...supplier, dependencies: service ? {} : edge },
                { name: "platform:", targets: [key] },
                version,
            ),
        );
        const check = fields => checkLibrary(path, supplier, { name: "platform:", targets: [key], ...fields }, version);
        check({});
        assert.throws(() => check({ name: "node:" }));
        assert.throws(() => check({ targets: settings.targets }));
        assert.throws(() => check({ ambient: ["fs"] }));
        assert.throws(() =>
            checkLibrary(
                path,
                { ...supplier, dependencies: { "@tsonic/common": version } },
                { name: "platform:", targets: [key] },
                version,
            ),
        );
        for (const target of targets.keys()) {
            const order = libraries([target]);
            assert.equal(order.filter(p => p === "libs/service").length, 1);
            if (service) {
                assert.ok(order.indexOf("libs/service") < order.indexOf(path));
            }
            assert.ok(order.includes(path) && order.indexOf(path) < order.indexOf("libs/common"));
        }
    }
});

// A local compiler reports every invocation and can fail or wait for a signal.
function compiler(key, row) {
    const binary = join(work, key + "-" + suffix(row));
    mkdirSync(join(binary, "bin"), { recursive: true });
    writeFileSync(
        join(binary, "bin/tsonic-" + key),
        `#!/usr/bin/env node
const fs = require("node:fs");
const key = require("node:path").basename(process.argv[1]).slice(7);
if (process.env.TEST_WAIT) {
    if (process.env.TEST_WAIT === "take") process.on("SIGTERM", () => process.exit(44));
    setInterval(() => {}, 500);
    console.log("ready");
} else {
    console.log(JSON.stringify([key, process.cwd(), process.argv.slice(2), process.env.TEST_NOTE]));
    if (process.argv[2] === "build") fs.writeFileSync(key + ".out", "changed");
    if (process.env.TEST_ECHO) process.stderr.write(fs.readFileSync(0));
    if (process.env.TEST_STOP === key) process.exitCode = 77;
}
`,
    );
    stageBinary(binary, key, version, row);
    const data = JSON.parse(read(join(binary, "package.json")));
    assert.equal(data.name, targets.get(key) + "-" + suffix(row));
    assert.deepEqual(data.os, [row.os]);
    assert.deepEqual(data.cpu, [row.cpu]);
    assert.deepEqual(data.libc, row.libc ? [row.libc] : undefined);
    return pack(binary, work);
}

// An offline lock needs local metadata for every optional host, including those npm filters out.
function packages(key) {
    const backend = join(work, key);
    stageBackend(backend, key, version);
    const binaries = hosts.map(row => [targets.get(key) + "-" + suffix(row), "file:" + compiler(key, row)]);
    return { name: targets.get(key), backend: pack(backend, work), binaries };
}

const js = packages("js"),
    mojo = packages("mojo");
function runtimeArchive(name) {
    const folder = join(work, name.split("/")[1]);
    mkdirSync(folder);
    const suppliers = [...targets.keys()].map(key => "@tsonic/platform-" + key);
    const needsService = ["@tsonic/platform-csharp", "@tsonic/platform-mojo"].includes(name);
    const dependencies =
        name === "@tsonic/common"
            ? Object.fromEntries(suppliers.map(key => [key, version]))
            : needsService
              ? { "@tsonic/service": version }
              : {};
    if (suppliers.includes(name)) {
        const key = name.slice("@tsonic/platform-".length);
        writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ name: "platform:", targets: [key] }));
    }
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name, version, dependencies }));
    return [name, "file:" + pack(folder, work)];
}

const overrides = Object.fromEntries(runtimePackages.map(runtimeArchive));
function project(...packages) {
    const folder = mkdtempSync(join(work, "example "));
    const dependencies = { tsonic: "file:" + archive };
    for (const pkg of packages) {
        dependencies[pkg.name] = "file:" + pkg.backend;
    }
    const optionalDependencies = Object.fromEntries(packages.flatMap(pkg => pkg.binaries));
    writeFileSync(
        join(folder, "package.json"),
        JSON.stringify({ private: true, dependencies, optionalDependencies, overrides }),
    );
    npm(folder, "install");
    for (const pkg of packages) {
        for (const [name] of pkg.binaries) {
            assert.equal(existsSync(join(folder, "node_modules", name)), name === pkg.name + "-" + suffix(host), name);
        }
    }
    const installed = join(folder, "node_modules/tsonic");
    const types = JSON.parse(read(join(installed, "package.json"))).types;
    assert.equal(types, "./types/index.d.ts");
    assert.equal(read(join(installed, types)), read(join(launcher, types)));
    return folder;
}

const command = cwd => join(cwd, "node_modules/.bin/tsonic");
function run(folder, words, env = {}) {
    const result = spawnSync(command(folder), words, {
        cwd: folder,
        encoding: "utf8",
        input: "a line\n",
        env: { ...process.env, TEST_NOTE: "note", ...env },
        timeout: 10000,
    });
    assert.ifError(result.error);
    return result;
}

function configure(folder, targets) {
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ targets }));
}

function reports(result) {
    assert.equal(result.status, 0, result.stderr);
    return result.stdout
        .trimEnd()
        .split("\n")
        .map(line => JSON.parse(line));
}

test("C# archives require the prepared SDK inspector alongside its source", () => {
    const source = mkdtempSync(join(work, "csharp source "));
    const input = mkdtempSync(join(work, "csharp install "));
    mkdirSync(join(source, "runtime"));
    for (const folder of [join(source, "reader"), input]) {
        mkdirSync(join(folder, "inspection"), { recursive: true });
        writeFileSync(join(folder, "inspection/Fields.cs"), "class Fields {}");
    }
    const reader = ["reader/Bridge.cs", "reader/Exports.cs"];
    mkdirSync(join(input, "reader"));
    for (const file of reader) {
        writeFileSync(join(input, file), "// generated");
    }
    writeFileSync(join(input, "reader/files.txt"), reader.join("\n"));
    const inspector = "inspection/Fields.dll";
    const check = () => runtimeSources("csharp", source, input);
    assert.throws(check, { code: "ENOENT", path: join(input, inspector) });
    writeFileSync(join(input, inspector), "");
    assert.throws(check, /inspection\/Fields\.dll/);
    writeFileSync(join(input, inspector), "prepared");
    assert.deepEqual(check().sort(), ["inspection/Fields.cs", inspector, ...reader, "reader/files.txt"]);
});

test("Rust archives require the exact root staged by the target and only the declared files", () => {
    const source = mkdtempSync(join(work, "rust source "));
    const runtime = join(source, "runtime");
    const input = mkdtempSync(join(work, "rust install "));
    mkdirSync(runtime);
    mkdirSync(join(source, "build"));
    writeFileSync(join(source, "package.json"), JSON.stringify({ version }));
    writeFileSync(join(source, "build/pattern-reader.mjs"), 'export const stagedRoot = text => text + "// staged";');
    const root = "pub mod text;\n";
    for (const folder of [runtime, input]) {
        writeFileSync(join(folder, "Cargo.toml"), `[package]\nname = "tsonic_runtime"\nversion = "${version}"\n`);
        writeFileSync(join(folder, "text.rs"), "pub struct Text;");
    }
    writeFileSync(join(runtime, "lib.rs"), root);
    writeFileSync(join(input, "pattern_reader.rs"), "// generated");
    const staged = root + "// staged";
    const check = () => runtimeSources("rust", source, input);
    for (const text of [root, staged.replace("staged", "stAged"), staged + "\n// extra"]) {
        writeFileSync(join(input, "lib.rs"), text);
        assert.throws(check, /lib\.rs/);
    }
    writeFileSync(join(input, "lib.rs"), staged);
    assert.deepEqual(check().sort(), ["Cargo.toml", "lib.rs", "pattern_reader.rs", "text.rs"]);
    writeFileSync(join(input, "unexpected.rs"), "// undeclared");
    assert.throws(check, /Rust runtime files/);
});

test("launcher options need no backend or project", () => {
    const cwd = project();
    assert.match(run(cwd, ["--help"]).stdout, /tsonic new/);
    assert.equal(run(cwd, ["--version"]).stdout, "tsonic " + version + "\n");
    for (const words of [
        [],
        ["help"],
        ["help", "js", "extra"],
        ["help", "bad"],
        ["new"],
        ["new", "other"],
        ["check"],
        ["run"],
        ["js", "build"],
    ]) {
        assert.equal(run(cwd, words).status, 2);
    }
    assert.match(run(cwd, ["new", "mojo"]).stderr, /npm install --save-dev @tsonic\/mojo/);
});

test("one backend, the packed bin link, a workspace and another install from the lock", () => {
    const cwd = project(js);
    assert.deepEqual(reports(run(cwd, ["help", "js"])), [["js", cwd, ["help"], "note"]]);
    assert.deepEqual(reports(run(cwd, ["new", "--library", "a b"])), [
        ["js", cwd, ["new", "--library", "a b"], "note"],
    ]);
    npm(cwd, "ci");
    const inner = join(cwd, "subfolder");
    mkdirSync(inner);
    configure(inner, ["js"]);
    const output = execFileSync(command(cwd), ["check"], { cwd: inner, encoding: "utf8" });
    assert.deepEqual(JSON.parse(output).slice(0, 3), ["js", inner, ["check"]]);
});

test("both settings forms preserve order, arguments, environment, streams and the first failing exit", () => {
    const cwd = project(js, mojo);
    assert.equal(run(cwd, ["new"]).status, 2);
    assert.equal(reports(run(cwd, ["new", "mojo"]))[0][0], "mojo");
    configure(cwd, { mojo: {}, js: {} });
    assert.equal(run(cwd, ["new"]).status, 2);
    assert.equal(run(cwd, ["new", "rust"]).status, 2);
    assert.deepEqual(reports(run(cwd, ["new", "js"])), [["js", cwd, ["new"], "note"]]);
    const words = ["build", "--diagnostics", "a b", "", '"q"', "$HOME *", "back\\slash", "new\nline", "ä"];
    assert.deepEqual(
        reports(run(cwd, words)),
        ["mojo", "js"].map(key => [key, cwd, words, "note"]),
    );
    configure(cwd, ["js", "mojo"]);
    assert.deepEqual(
        reports(run(cwd, ["check"])).map(row => row[0]),
        ["js", "mojo"],
    );
    const stopped = run(cwd, ["check"], { TEST_ECHO: "yes", TEST_STOP: "js" });
    assert.equal(stopped.status, 77);
    assert.equal(stopped.stderr, "a line\n");
    assert.equal(JSON.parse(stopped.stdout)[0], "js");
    configure(cwd, ["mojo"]);
    assert.equal(reports(run(cwd, ["new"]))[0][0], "mojo");
    assert.equal(run(cwd, ["new", "js"]).status, 2);
});

test("one named target needs no other installed backend", () => {
    const cwd = project(mojo);
    configure(cwd, ["js", "mojo"]);
    const check = ["check", "--diagnostics", "5"];
    assert.deepEqual(reports(run(cwd, ["check", "mojo", ...check.slice(1)])), [["mojo", cwd, check, "note"]]);
    configure(cwd, { js: {}, mojo: {} });
    assert.deepEqual(reports(run(cwd, ["build", "mojo"])), [["mojo", cwd, ["build"], "note"]]);
    for (const name of ["rust", "other"]) {
        const error = run(cwd, ["build", name]);
        assert.equal(error.status, 1);
        assert.equal(
            error.stderr,
            `tsonic build ${name}: SET03 Unknown target ${name}. Configured targets: js, mojo.\n`,
        );
        assert.equal(error.stdout, "");
    }
    assert.equal(run(cwd, ["check", "mojo", "js"]).status, 2);
});

test("all targets must be installed before the first compiler starts", () => {
    let cwd = project(js);
    configure(cwd, ["js", "mojo"]);
    for (const key of ["js", "mojo"]) {
        writeFileSync(join(cwd, key + ".out"), "previous");
    }
    function refused(pattern) {
        const error = run(cwd, ["build"]);
        assert.equal(error.status, 3);
        assert.match(error.stderr, pattern);
        assert.equal(error.stdout, "");
        for (const key of ["js", "mojo"]) {
            assert.equal(read(join(cwd, key + ".out")), "previous");
        }
    }
    refused(/Target mojo requires @tsonic\/mojo/);
    cwd = project(js, mojo);
    npm(cwd, "ci", "--omit=optional");
    configure(cwd, ["js", "mojo"]);
    for (const key of ["js", "mojo"]) {
        writeFileSync(join(cwd, key + ".out"), "previous");
    }
    refused(/--include=optional.*--omit=optional/);
    npm(cwd, "ci", "--include=optional");
    const folder = join(cwd, "node_modules", targets.get("mojo") + "-" + suffix(host));
    const path = join(folder, "package.json"),
        data = JSON.parse(read(path));
    writeFileSync(path, JSON.stringify({ ...data, version: "0.1.2" }));
    refused(/version 0\.1\.2, required.*lock file/);
    writeFileSync(path, JSON.stringify(data));
    const binary = join(folder, data.exports["./compiler"]);
    renameSync(binary, binary + ".missing");
    refused(/ENOENT.*tsonic-mojo/);
});

test("invalid settings stop dispatch and preserve the places of fields and array entries", () => {
    const cwd = project();
    for (const [source, pattern] of [
        ["{}", /SET03.*missing/],
        ['{"targets":[]}', /SET03.*at least/],
        ['{"targets":["js","js"]}', /:1:18 SET03.*twice/],
        ['{"targets":{\n "unknown":{}}}', /:2:2 SET03.*unknown/],
        ['{"targets":["js"],"t\\u0061rgets":[]}', /SET02[^]*related tsonic.json:1:2/],
        ['{"targets":[null]}', /SET01/],
        ['{"targets":["\\ud800"]}', /SET01/],
        ['{"targets":["js"],}', /SET01/],
        ['{"targets":["js"]}//', /SET01/],
        [Buffer.from([0xff]), /SET01.*UTF-8/],
        [" ".repeat(1048577), /SET01.*1 MiB/],
        ["[".repeat(65) + "]".repeat(65), /SET01.*64 levels/],
    ]) {
        writeFileSync(join(cwd, "tsonic.json"), source);
        const failure = run(cwd, ["check"]);
        assert.equal(failure.status, 1, failure.stderr);
        assert.match(failure.stderr, pattern);
        assert.equal(failure.stdout, "");
    }
});

test("runtime packages and the matching supplier come from the installed wrapper", () => {
    const folder = mkdtempSync(join(work, "renamed "));
    const name = "@example/library";
    const platform = "some-provider";
    const data = {
        name: "compiler",
        version,
        dependencies: { [name]: version },
        tsonic: { target: "mojo", runtime: { package: name, platform } },
    };
    const runtime = join(folder, "node_modules", name);
    const supplier = join(runtime, "node_modules", platform);
    mkdirSync(supplier, { recursive: true });
    writeFileSync(
        join(runtime, "package.json"),
        JSON.stringify({ name, version, dependencies: { [platform]: version } }),
    );
    writeFileSync(join(supplier, "package.json"), JSON.stringify({ name: platform, version }));
    const settings = targets =>
        writeFileSync(join(supplier, "tsonic.json"), JSON.stringify({ name: "service:", targets }));
    const resolve = () => runtimeFor({ folder, data }, "mojo");
    settings({ mojo: {} });
    assert.equal(resolve().folder, runtime);
    assert.throws(() => runtimeFor({ folder, data }, "rust"), /declare its runtime/);
    for (const keys of [["rust"], ["mojo", "js"], []]) {
        settings(keys);
        assert.throws(resolve, /library for mojo alone/);
    }
    settings(["mojo"]);
    data.tsonic.runtime.platform = "../other";
    assert.throws(resolve, /direct runtime dependency/);
    data.tsonic.runtime.platform = platform;
    data.dependencies = {};
    assert.throws(resolve, /direct runtime dependency/);
});

test("a mismatched supplier or a second physical runtime stops the build before emission", () => {
    const cwd = project(js, mojo);
    configure(cwd, ["js", "mojo"]);
    const root = join(cwd, "node_modules/@tsonic");
    const path = join(root, "platform-mojo/package.json");
    const original = read(path);
    writeFileSync(path, JSON.stringify({ ...JSON.parse(original), version: "0.1.0" }));
    assert.match(run(cwd, ["build"]).stderr, /requires @tsonic\/platform-mojo at exactly/);
    writeFileSync(path, original);
    const second = join(root, "mojo/node_modules/@tsonic/common");
    mkdirSync(second, { recursive: true });
    writeFileSync(join(second, "package.json"), read(join(root, "common/package.json")));
    assert.match(run(cwd, ["build"]).stderr, /Two installed instances of @tsonic\/common/);
    assert.equal(existsSync(join(cwd, "js.out")), false);
    assert.equal(existsSync(join(cwd, "mojo.out")), false);
});

test("two selected suppliers must resolve a finished library to the same installation", () => {
    const cwd = project(mojo, js);
    configure(cwd, ["mojo", "js"]);
    const root = join(cwd, "node_modules/@tsonic");
    const owner = join(root, "platform-js");
    const path = join(owner, "package.json");
    const manifest = JSON.parse(read(path));
    manifest.dependencies = { "@tsonic/service": version };
    writeFileSync(path, JSON.stringify(manifest));
    const second = join(owner, "node_modules/@tsonic/service");
    mkdirSync(second, { recursive: true });
    writeFileSync(join(second, "package.json"), read(join(root, "service/package.json")));
    assert.match(run(cwd, ["build"]).stderr, /Two installed instances of @tsonic\/service/);
    assert.equal(existsSync(join(cwd, "mojo.out")), false);
});

test("a selected platform cannot depend back on common", () => {
    const cwd = project(mojo);
    configure(cwd, ["mojo"]);
    const path = join(cwd, "node_modules/@tsonic/platform-mojo/package.json");
    const manifest = JSON.parse(read(path));
    manifest.dependencies = { "@tsonic/common": version };
    writeFileSync(path, JSON.stringify(manifest));
    assert.match(run(cwd, ["build"]).stderr, /platform-mojo must not depend on @tsonic\/common/);
    assert.equal(existsSync(join(cwd, "mojo.out")), false);
});

test("one table sets dependency versions, host filters and selection errors", () => {
    for (const [key, name] of targets) {
        const folder = join(work, "meta-" + key);
        stageBackend(folder, key, version);
        const data = JSON.parse(read(join(folder, "package.json")));
        assert.deepEqual(
            data.optionalDependencies,
            Object.fromEntries(hosts.map(row => [name + "-" + suffix(row), version])),
        );
        assert.deepEqual(data.dependencies, { "@tsonic/common": version });
        assert.equal(data.tsonic.target, key);
        assert.equal(data.tsonic.runtime.package, "@tsonic/common");
        assert.equal(data.tsonic.runtime.platform, "@tsonic/platform-" + key);
        assert.deepEqual(data.tsonic.runtime.failure, { module: "common:failure", factory: "makeReport" });
        assert.deepEqual(
            data.tsonic.runtime.events,
            key === "csharp"
                ? {
                      module: "common:events/program",
                      eventOwner: "eventOwner",
                      offer: "offer",
                  }
                : undefined,
        );
        assert.equal(data.tsonic.runtime.wait, undefined);
        assert.deepEqual(
            data.tsonic.runtime.executor,
            key === "rust" || key === "mojo"
                ? {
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
                  }
                : undefined,
        );
        assert.deepEqual(
            data.tsonic.runtime.broker,
            key === "js"
                ? undefined
                : {
                      module: "common:executor/broker",
                      readyWhile: "readyWhile",
                      handle: "handle",
                      wake: "wake",
                      wait: "wait",
                      cancel: "cancel",
                      shutdown: "shutdown",
                      idle: "idle",
                  },
        );
    }
    for (const row of hosts) {
        assert.equal(select(row.os, row.cpu, row.libc), row);
    }
    assert.deepEqual(hosts.map(suffix), ["linux-x64", "darwin-arm64"]);
    for (const row of [
        ["linux", "arm64", "glibc"],
        ["linux", "x64", "musl"],
        ["darwin", "x64"],
        ["darwin", "arm64", "glibc"],
    ]) {
        assert.throws(() => select(...row), /Unsupported host.*linux-x64 glibc, darwin-arm64\.$/);
    }
});

test("signals reach the active process and preserve its termination", { timeout: 30000 }, async () => {
    const cwd = project(js, mojo);
    configure(cwd, ["js", "mojo"]);
    for (const [signal, wait] of [
        ["SIGTERM", "take"],
        ["SIGINT", "pass"],
        ["SIGTERM", "pass"],
        ["SIGHUP", "pass"],
    ]) {
        const child = spawn(command(cwd), ["build"], { cwd, env: { ...process.env, TEST_WAIT: wait }, timeout: 5000 });
        child.stdout.once("data", () => child.kill(signal));
        const ended = await new Promise(done => child.on("close", (...values) => done(values)));
        assert.deepEqual(ended, wait === "take" ? [44, null] : [null, signal]);
    }
});
