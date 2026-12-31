import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import test from "node:test";
import { commandSources, nativeSources, placed } from "../../build/command-package.mjs";
import { nativeCommand } from "../../build/native-command.mjs";
import { emit } from "../output/source.mjs";
import { application, runtime } from "../support/build.mjs";

const text = file => readFileSync(file, "utf8");
const json = file => JSON.parse(text(file));
const registry = "registry+https://github.com/rust-lang/crates.io-index";
const crates = new Map([["libc", "https://github.com/rust-lang/libc"]]);
// Only the native compiler reads Rustdoc JSON. Its ordered object representation uses indexmap.
const commandCrates = new Map([
    ...crates,
    ["serde_json", "https://github.com/serde-rs/json"],
    ...["serde", "serde_core", "serde_derive"].map(name => [name, "https://github.com/serde-rs/serde"]),
    ["indexmap", "https://github.com/indexmap-rs/indexmap"],
    ["equivalent", "https://github.com/indexmap-rs/equivalent"],
    ["foldhash", "https://github.com/orlp/foldhash"],
    ["hashbrown", "https://github.com/rust-lang/hashbrown"],
    ["memchr", "https://github.com/BurntSushi/memchr"],
    ...["itoa", "proc-macro2", "syn", "quote", "unicode-ident", "zmij"].map(name => [
        name,
        "https://github.com/dtolnay/" + name,
    ]),
]);
const tools = new Map([
    ["@tsonic/host", "../shared"],
    ["@tsonic/javascript", "../js"],
    ["@tsonic/node-js", "../../libs/modules/node/js"],
]);

test("the runtime inventory covers every handwritten module", () => {
    const doc = text("design/hld/01-output.md").split("| Runtime file |")[1].split("\n\n")[0];
    const files = [...doc.matchAll(/^\| `([^`]+\.rs)` \| \S.+ \|$/gm)].map(match => match[1]).sort();
    const sources = folder =>
        readdirSync(folder, { recursive: true })
            .filter(file => file.endsWith(".rs"))
            .sort();
    assert.deepEqual(files, sources("runtime"));
});

test("the staged runtime matches the crate byte for byte without a generated parser", () => {
    const sources = folder =>
        readdirSync(folder, { recursive: true, withFileTypes: true })
            .filter(entry => entry.isFile())
            .map(entry => relative(folder, join(entry.parentPath, entry.name)))
            .sort();
    const paths = sources("runtime").filter(path => path === "Cargo.toml" || path.endsWith(".rs"));
    assert.deepEqual(sources(runtime), paths);
    for (const path of paths) {
        assert.deepEqual(readFileSync(join(runtime, path)), readFileSync(join("runtime", path)), path);
    }
});

function denied(packages, local, allowed = crates) {
    return packages.filter(pkg => {
        if (pkg.source === null) {
            return local.get(pkg.name) !== pkg.manifest_path;
        }
        return pkg.source !== registry || !allowed.has(pkg.name) || allowed.get(pkg.name) !== pkg.repository;
    });
}

function label(pkg) {
    return pkg.name + "@" + pkg.version;
}

function cargo(folder, ...args) {
    return execFileSync("cargo", [...args, "--offline"], {
        cwd: folder,
        encoding: "utf8",
        timeout: 30000,
        maxBuffer: 16 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
    });
}

function verify(context, folder, paths, locked = false, allowed = crates) {
    const local = new Map(Object.entries(paths).map(([name, path]) => [name, realpathSync(join(path, "Cargo.toml"))]));
    const root = JSON.parse(cargo(folder, "metadata", "--format-version=1", "--all-features", "--no-deps"));
    for (const pkg of root.packages) {
        context.diagnostic(
            pkg.name +
                " declares " +
                pkg.dependencies
                    .map(dep => dep.name + "@" + dep.req)
                    .sort()
                    .join(", "),
        );
    }
    if (!locked) {
        cargo(folder, "generate-lockfile");
    }
    const graph = JSON.parse(cargo(folder, "metadata", "--format-version=1", "--all-features", "--locked"));
    assert.ok(graph.resolve?.root && graph.packages.length);
    context.diagnostic(graph.packages.map(label).sort().join(", "));
    assert.deepEqual(denied(graph.packages, local, allowed).map(label).sort(), []);
}

test("locked Rust runtime dependencies", context => {
    verify(context, "runtime", { tsonic_runtime: "runtime" }, true, new Map());
});

test("emitted Rust application dependencies", context => {
    const { project, diagnostic } = emit("export function main(): void {}", true);
    assert.equal(diagnostic, null);
    const folder = application(project);
    verify(context, folder, { application: folder, tsonic_runtime: runtime });
});

const libs = process.env.TSONIC_LIBS ?? resolve("../../libs");

test("native compiler dependencies", async context => {
    const folder = join(temporaryDirectory("rust-dependencies-"), "command");
    await nativeCommand(folder, runtime, libs);
    const { selfBuildSources } = await import("@tsonic/host/build");
    const shared = await selfBuildSources("utf8");
    assert.equal(shared.size, 6);
    const sources = await nativeSources();
    for (const [path, body] of shared) {
        const file = join(folder, "src", path);
        assert.equal(text(file), placed(path, body));
        assert.equal(sources.get(path).native, null);
        assert.equal(existsSync(file.replace(/\.ts$/, ".rs")), false);
    }
    const bitcast = "frontend/platform/bitcast.ts";
    assert.equal(text(join(folder, "src", bitcast)), text("host/bitcast.ts"));
    const seed = await commandSources();
    const tool = "backend/libraries/tool.ts";
    const staged = text(join(folder, "src", tool));
    const original = seed.get(tool).text;
    assert.ok(!original.includes("tool.rs"));
    assert.match(staged, /from "\.\/tool\.rs";/);
    for (const [, name] of original.matchAll(/export declare function (\w+)\(/g)) {
        assert.ok(staged.includes(name + " as native_" + name));
        assert.ok(staged.includes("binds: native_" + name + ","));
    }
    assert.equal(staged.slice(staged.indexOf("\n") + 1).replaceAll(/binds: native_\w+, /g, ""), original);
    assert.equal(seed.has(bitcast), false);
    assert.ok(seed.get("frontend/platform/ieee.ts").native);
    const scope = join(folder, "node_modules/@tsonic");
    for (const [name, source] of [
        ["common", "common"],
        ["globals-native", "modules/js/native"],
        ["node-native", "modules/node/native"],
        ["platform-rust", "platform/rust"],
    ]) {
        const path = join(scope, name);
        assert.deepEqual(json(join(path, "package.json")), json(join(libs, source, "package.json")));
        assert.deepEqual(json(join(path, "tsonic.json")), json(join(libs, source, "tsonic.json")));
        assert.equal(existsSync(join(path, "Cargo.toml")), name === "platform-rust");
    }
    const declared = JSON.parse(cargo(folder, "metadata", "--format-version=1", "--no-deps")).packages[0].dependencies;
    assert.deepEqual(declared.map(d => d.name).sort(), ["libc", "platform_rust", "serde_json", "tsonic_runtime"]);
    verify(
        context,
        folder,
        {
            "tsonic-rust": folder,
            platform_rust: join(scope, "platform-rust"),
            tsonic_runtime: join(scope, "rust/runtime"),
        },
        false,
        commandCrates,
    );
});

test("platform provider dependencies with all features", context => {
    const folder = join(temporaryDirectory("rust-provider-"), "platform-rust");
    for (const file of ["Cargo.toml", "src", "Cargo.lock"]) {
        cpSync(join(libs, "platform/rust", file), join(folder, file), { recursive: true });
    }
    const installed = join(folder, "node_modules/@tsonic/rust/runtime");
    cpSync(runtime, installed, { recursive: true });
    verify(context, folder, { platform_rust: folder, tsonic_runtime: installed }, true);
});

function npmEdges(manifest) {
    return ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].flatMap(kind =>
        Object.entries(manifest[kind] ?? {}),
    );
}

const libraries = new Map([
    ["@tsonic/common", "common"],
    ["@tsonic/globals-js", "modules/js/js"],
    ["@tsonic/service", "service"],
    ...["js", "rust", "csharp", "mojo"].map(name => ["@tsonic/platform-" + name, "platform/" + name]),
]);

function localPackages(root) {
    const paths = new Map([...tools].map(([name, path]) => [name, relative(root, resolve(path))]));
    // @tsonic/platform-rust declares this package as its dependency.
    paths.set("@tsonic/rust", relative(root, resolve(".")));
    for (const [name, path] of libraries) {
        paths.set(name, relative(root, resolve(libs, path)));
    }
    return paths;
}

function npmProblems(lock, manifests, inventory, root = ".") {
    const failures = new Set();
    const targets = localPackages(root);
    const allowed = new Map([...targets].map(([name, path]) => [path, name]));
    for (const [path, entry] of Object.entries(lock.packages)) {
        if (path === "") {
            continue;
        }
        if (
            entry.link &&
            allowed.has(entry.resolved) &&
            path === "node_modules/" + allowed.get(entry.resolved) &&
            lock.packages[entry.resolved]?.name === allowed.get(entry.resolved)
        ) {
            continue;
        }
        inventory.add(path + "@" + entry.version);
        if (
            path === "node_modules/typescript" &&
            entry.version === "6.0.3" &&
            entry.resolved === "https://registry.npmjs.org/typescript/-/typescript-6.0.3.tgz" &&
            entry.integrity === json("../../package-lock.json").packages[path].integrity
        ) {
            continue;
        }
        if (!entry.name || allowed.get(path) !== entry.name) {
            failures.add(path);
        }
    }
    for (const manifest of [...Object.values(lock.packages), ...manifests]) {
        for (const [name, version] of npmEdges(manifest)) {
            const row = manifest.name + " -> " + name + "@" + version;
            inventory.add(row);
            if (
                name === "typescript" &&
                version === "6.0.3" &&
                ["@tsonic/host", "@tsonic/javascript"].includes(manifest.name)
            ) {
                continue;
            }
            const target = targets.get(name);
            // npm records the direct links of a package. Check omitted edges of its
            // linked libraries against the actual package at its only allowed path.
            if (
                target &&
                libraries.has(name) &&
                !lock.packages[target] &&
                !lock.packages["node_modules/" + name] &&
                libraries.has(manifest.name)
            ) {
                const library = json(join(root, target, "package.json"));
                if (library.name === name && version === library.version) {
                    continue;
                }
            }
            if (
                !target ||
                lock.packages[target]?.name !== name ||
                !lock.packages["node_modules/" + name]?.link ||
                lock.packages["node_modules/" + name].resolved !== target ||
                !["file:" + target, lock.packages[target].version].includes(version)
            ) {
                failures.add(row);
            }
        }
    }
    return [...failures].sort();
}

test("bootstrap, tooling and linked npm dependencies", context => {
    const lock = json("package-lock.json");
    const manifests = [json("package.json")];
    const inventory = new Set();
    const problems = npmProblems(lock, manifests, inventory);
    for (const name of tools.keys()) {
        const folder = join("node_modules", name);
        const linked = json(join(folder, "package.json"));
        assert.equal(linked.name, name);
        const graph = json(join(folder, "package-lock.json"));
        problems.push(
            ...npmProblems(graph, [linked], inventory, realpathSync(folder)).map(
                problem => name + " includes " + problem,
            ),
        );
    }
    context.diagnostic([...inventory].sort().join(", "));
    assert.deepEqual(problems, []);
});

test("indirect, renamed and substituted dependencies fail the same checks", () => {
    const libc = { name: "libc", source: registry, repository: crates.get("libc") };
    const indirect = { name: "indirect", source: registry, repository: crates.get("libc") };
    const fake = { name: "platform_rust", source: null, manifest_path: "/other/Cargo.toml" };
    const renamed = { ...libc, source: "git+https://example.invalid/libc" };
    const local = new Map([["platform_rust", "/expected/Cargo.toml"]]);
    assert.deepEqual(denied([libc, indirect, fake, renamed], local), [indirect, fake, renamed]);
    const packages = {
        "../shared": { name: "@tsonic/host", optionalDependencies: { "@tsonic/host": "npm:alien@1" } },
        "node_modules/@tsonic/host": { link: true, resolved: "../shared" },
    };
    assert.deepEqual(npmProblems({ packages }, [], new Set()), ["@tsonic/host -> @tsonic/host@npm:alien@1"]);
});
