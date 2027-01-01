import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, realpath, readdir } from "node:fs/promises";
import { isBuiltin } from "node:module";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { packagePaths, packageRoot } from "./packages.mjs";
import { projectsOf } from "../support/emission.mjs";

// The linked packages in this checkout declare each other by version.
// Follow the same source package when npm kept its link beside the consumer.
const workspace = new Map([
    ["@tsonic/common", "../../libs/common"],
    ["@tsonic/node-js", "../../libs/modules/node/js"],
    ["@tsonic/globals-js", "../../libs/modules/js/js"],
    ["@tsonic/node-native", "../../libs/modules/node/native"],
    ["@tsonic/globals-native", "../../libs/modules/js/native"],
    ["@tsonic/platform-csharp", "../../libs/platform/csharp"],
    ["@tsonic/platform-js", "../../libs/platform/js"],
    ["@tsonic/platform-mojo", "../../libs/platform/mojo"],
    ["@tsonic/platform-rust", "../../libs/platform/rust"],
    ["@tsonic/service", "../../libs/service"],
    ["@tsonic/rust", "../rust"],
]);
const own = new Set(
    ["host", "mojo", "javascript", "gpu", "json", "memory", "pointers", "simd"].map(name => "@tsonic/" + name),
);
for (const name of workspace.keys()) {
    own.add(name);
}

function typescript(row, section, version) {
    return (
        version === "6.0.3" &&
        ((row.name === "@tsonic/host" && section === "devDependencies") ||
            (row.name === "@tsonic/javascript" && section === "dependencies"))
    );
}

function tool(row, name, version) {
    return (
        name === "typescript" &&
        sections.some(section => row[section]?.[name] === version && typescript(row, section, version))
    );
}

const sections = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
const read = path => readFile(path, "utf8");
const manifest = async path => JSON.parse(await read(path));

function inventory() {
    const listed = new Set(),
        rejected = new Set();
    function add(parent, target, ok) {
        const row = parent + " -> " + target;
        listed.add(row);
        if (!ok) {
            rejected.add(row);
        }
    }
    return { add, listed, rejected };
}

function report(context, rows) {
    for (const edge of [...rows.listed].sort()) {
        context.diagnostic(edge);
    }
    assert.deepEqual([...rows.rejected].sort(), [], "dependency outside lowering section 9");
}

function dependencies(row, add) {
    const edges = new Set();
    for (const section of sections) {
        // An installed dependency does not bring the tools used in its own development.
        if (section === "devDependencies" && !own.has(row.name)) {
            continue;
        }
        for (const [name, version] of Object.entries(row[section] ?? {})) {
            const source = row.name + " " + section;
            const allowed =
                name === "typescript"
                    ? typescript(row, section, version)
                    : own.has(name) && !/^(?:npm:|https?:|git)/.test(version);
            add(source, name + "@" + version, allowed);
            edges.add(name);
        }
    }
    for (const name of row.bundleDependencies ?? row.bundledDependencies ?? []) {
        add(row.name + " bundled", name, own.has(name));
        edges.add(name);
    }
    return edges;
}

function locked(lock, add) {
    assert.ok(lock.packages, "an npm lock must identify every installed package");
    for (const [path, row] of Object.entries(lock.packages)) {
        const target = row.link ? lock.packages[row.resolved] : row;
        const name = path.includes("node_modules/") ? path.split("node_modules/").at(-1) : row.name;
        const bootstrap =
            path === "node_modules/typescript" &&
            !row.link &&
            (row.name ?? name) === name &&
            tool(lock.packages[""], name, row.version) &&
            row.resolved === "https://registry.npmjs.org/typescript/-/typescript-6.0.3.tgz" &&
            row.integrity ===
                "sha512-y2TvuxSZPDyQakkFRPZHKFm+KKVqIisdg9/CZwm9ftvKXLP8NRWj38/ODjNbr43SsoXqNuAisEf1GdCxqWcdBw==";
        add("lock " + (path || "."), target?.name ?? name, bootstrap || (own.has(name) && target?.name === name));
        if (!row.link) {
            dependencies({ ...row, name }, add);
        } else if (!target || !row.resolved.startsWith("../")) {
            add(path, "unverified package link", false);
        }
    }
}

function locate(root, name) {
    for (let dir = root; ; dir = dirname(dir)) {
        const candidate = join(dir, "node_modules", name, "package.json");
        if (existsSync(candidate)) {
            return candidate;
        }
        if (dir === dirname(dir)) {
            const library = workspace.get(name);
            const file = library && resolve(library, "package.json");
            return file && existsSync(file) ? file : null;
        }
    }
}

async function installed(root, seen, add) {
    const path = await realpath(join(root, "package.json"));
    if (seen.has(path)) {
        return;
    }
    seen.add(path);
    const pkg = await manifest(path);
    const lock = join(dirname(path), "package-lock.json");
    if (own.has(pkg.name) && existsSync(lock)) {
        locked(await manifest(lock), add);
    }
    for (const name of dependencies(pkg, add)) {
        const found = locate(dirname(path), name);
        if (!found) {
            // A dev-only link may live in a different checkout. Its declared edge is still checked.
            if (pkg.dependencies?.[name] && !pkg.optionalDependencies?.[name]) {
                add(pkg.name, "missing " + name, false);
            }
            continue;
        }
        const dep = await manifest(found);
        const version = pkg.dependencies?.[name];
        const matches = !version || !/^\d+\.\d+\.\d+$/.test(version) || dep.version === version;
        add(
            pkg.name,
            name + "@" + dep.version,
            name === dep.name && matches && (own.has(name) || tool(pkg, name, dep.version)),
        );
        await installed(dirname(found), seen, add);
    }
}

const gpuModules = new Set([
    "max.gpu",
    "max.gpu.host",
    "max.gpu.host.device_attribute",
    "max.gpu.host.device_graph",
    "max.gpu.primitives.warp",
]);

function imports(source, area, add, linked = []) {
    const statement = /^\s*(?:from\s+([\w.]+)\s+import\s+.+|import\s+([^#\n]+))/gm;
    for (const [, from, modules] of source.matchAll(statement)) {
        for (const module of from ? [from] : modules.split(",")) {
            const name = module.trim().split(/\s+/)[0];
            if (name.startsWith(".")) {
                continue;
            }
            const root = name.split(".")[0];
            add(
                area,
                name,
                linked.includes(name) ||
                    (area === "@tsonic/platform-mojo" && gpuModules.has(name)) ||
                    ["std", "tsonic_runtime", "tsonic_program", "tsonic_frames", "tsonic_types"].includes(root),
            );
        }
    }
}

// Parse import and re-export entries with the Node module parser. Do not
// execute any of these modules, including untrusted fixture text.
function javascript(files, area, add) {
    if (!files.length) {
        return;
    }
    const reader = `
        import { SourceTextModule } from "node:vm";
        import { readFileSync } from "node:fs";
        const names = new Set();
        for (const { path, source } of JSON.parse(readFileSync(0, "utf8"))) {
            const code = source ?? readFileSync(path, "utf8");
            for (const entry of new SourceTextModule(code).moduleRequests) names.add(entry.specifier);
            for (const [, name] of code.matchAll(/\\b(?:import|require)\\s*\\(\\s*["']([^"'\\n]+)["']/g)) names.add(name);
        }
        process.stdout.write(JSON.stringify([...names]));
    `;
    const args = ["--experimental-vm-modules", "--no-warnings", "--input-type=module", "-e", reader];
    const listed = execFileSync(process.execPath, args, { input: JSON.stringify(files), encoding: "utf8" });
    for (const name of JSON.parse(listed)) {
        if (name.startsWith("./") || name.startsWith("../")) {
            continue;
        }
        add(area, name, isBuiltin(name) || own.has(name.split("/").slice(0, 2).join("/")));
    }
}

function pixi(source, area, add) {
    const pins = new Map([["mojo-compiler", "==1.3.0"]]);
    const gpu = area === "@tsonic/gpu";
    if (gpu) {
        pins.set("max-core", "==26.8.0");
    }
    let section;
    for (const line of source.split("\n").map(s => s.trim())) {
        if (!line || line.startsWith("#")) {
            continue;
        }
        if (line.startsWith("[")) {
            section = line;
            add(area, section, section === "[dependencies]");
            continue;
        }
        const entry = /^([\w-]+)\s*=\s*"([^"]+)"\s*(?:#.*)?$/.exec(line);
        const allowed = section === "[dependencies]" && entry !== null && pins.get(entry[1]) === entry[2];
        add(area, line, allowed);
        if (allowed) {
            pins.delete(entry[1]);
        }
    }
    if (gpu) {
        for (const [name, version] of pins) {
            add(area, "missing " + name + " " + version, false);
        }
    }
}

async function sources(path, area, add) {
    const files = [];
    for (const name of await readdir(path, { recursive: true })) {
        if (name.endsWith(".mojo")) {
            imports(await read(join(path, name)), area, add);
        }
        if (/\.m?js$/.test(name)) {
            files.push({ path: join(path, name) });
        }
    }
    javascript(files, area, add);
}

test("every source runtime file has one reason in the design", async () => {
    const design = await read("design/hld/08a-dependencies.md");
    const table = design.split("| Runtime file under ")[1];
    const rows = [...table.matchAll(/^\| \x60([^\x60]+\.mojo)\x60 \| [^|]+\|$/gm)].map(row => row[1]);
    const disk = (await readdir("runtime", { recursive: true })).filter(path => path.endsWith(".mojo"));
    assert.deepEqual(rows.sort(), disk.sort());
});

test("reject indirect packages, misleading scopes, alias targets and nonstandard native imports", () => {
    const rows = inventory();
    locked(
        {
            packages: {
                "": { name: "@tsonic/mojo" },
                "../shared": { name: "@tsonic/host", dependencies: { other: "1" } },
                "node_modules/@tsonic/unknown": { name: "@tsonic/unknown" },
            },
        },
        rows.add,
    );
    dependencies({ name: "app", dependencies: { "@tsonic/mojo": "npm:alien" } }, rows.add);
    imports("from std.sys import exit\nimport std.time, other.native as alias", "runtime", rows.add);
    javascript(
        [{ source: 'const x = "from"; import { join } from "node:path"; import "outside";' }],
        "compiler",
        rows.add,
    );
    pixi('[dependencies]\nmojo-compiler = "==1.3.0"\nthird = "1"', "package", rows.add);
    assert.equal(rows.rejected.size, 6);
});

test("only the GPU package pairs the pinned MAX runtime with the pinned Mojo compiler", () => {
    const compiler = 'mojo-compiler = "==1.3.0"';
    const max = 'max-core = "==26.8.0"';
    for (const [area, lines, allowed] of [
        ["@tsonic/gpu", [compiler, max], true],
        ["@tsonic/gpu", [max, compiler], true],
        ["@tsonic/gpu", [compiler], false],
        ["@tsonic/gpu", [max], false],
        ["@tsonic/gpu", [compiler, 'max-core = "==26.8.1"'], false],
        ["@tsonic/gpu", ['mojo-compiler = "==1.3.1"', max], false],
        ["@tsonic/gpu", [compiler, max, 'max-core-extra = "==26.8.0"'], false],
        ["@tsonic/gpu", [compiler, max, max], false],
        ["@tsonic/gpu-extra", [compiler, max], false],
        ["@tsonic/platform-mojo", [compiler, max], false],
    ]) {
        const rows = inventory();
        pixi(["[dependencies]", ...lines].join("\n"), area, rows.add);
        assert.equal(rows.rejected.size === 0, allowed, area + " " + lines.join(", "));
    }
});

test("only the Mojo platform imports the five GPU modules", () => {
    const platform = "@tsonic/platform-mojo";
    const rows = inventory();
    imports(
        "from max.gpu import global_idx\nimport max.gpu.host, max.gpu.host.device_attribute\n" +
            "from max.gpu.host.device_graph import DeviceGraph\nimport max.gpu.primitives.warp as warp",
        platform,
        rows.add,
    );
    assert.equal(rows.listed.size, 5);
    assert.equal(rows.rejected.size, 0);
    for (const [area, name] of [
        [platform, "max"],
        [platform, "max.gpu.host.other"],
        [platform, "max.gpu.host.device_graph_extra"],
        [platform, "max.gpu.primitives"],
        [platform + "-extra", "max.gpu"],
        ["@tsonic/gpu", "max.gpu.host"],
        ["output", "max.gpu.primitives.warp"],
    ]) {
        const denied = inventory();
        imports("import " + name, area, denied.add);
        assert.deepEqual([...denied.rejected], [area + " -> " + name]);
    }
});

test("only the two compiler tool edges use the pinned TypeScript version", () => {
    for (const [name, section, version, allowed] of [
        ["host", "devDependencies", "6.0.3", true],
        ["javascript", "dependencies", "6.0.3", true],
        ["host", "dependencies", "6.0.3", false],
        ["javascript", "dependencies", "^6.0.3", false],
        ["mojo", "devDependencies", "6.0.3", false],
        ["common", "dependencies", "6.0.3", false],
    ]) {
        const rows = inventory();
        dependencies({ name: "@tsonic/" + name, [section]: { typescript: version } }, rows.add);
        assert.equal(rows.rejected.size, allowed ? 0 : 1);
    }
});

test("compiler dependencies including linked and indirect packages", async context => {
    const rows = inventory();
    await installed(resolve("."), new Set(), rows.add);
    for (const path of ["dist", "build", "host", "command", "reader", "runtime"]) {
        await sources(path, path, rows.add);
    }
    report(context, rows);
});

test("a generated project depends only on our modules and standard modules", context => {
    const rows = inventory();
    const source = "export async function run(x: int32): Task<int32> { return x; }";
    for (const project of projectsOf({ source, library: true }).projects) {
        for (const file of project.files) {
            if (file.path.endsWith(".mojo")) {
                // The case driver links precisely these two modules in support/adapter.mjs.
                imports(file.text, "output", rows.add, ["native.loop", "support"]);
            }
        }
    }
    report(context, rows);
});

test("library dependencies and native module imports", async context => {
    const base = process.env.TSONIC_MOJO_PACKAGES;
    if (process.env.TSONIC_MOJO_RELEASE) {
        assert.ok(base, "supply the library trees");
    }
    if (!base) {
        return context.skip("no separate library tree supplied");
    }
    const rows = inventory();
    for (const { name, manifest: packaged } of await packagePaths(base)) {
        const path = join(base, name);
        let area = name;
        if (packaged) {
            const pkg = await manifest(join(path, "package.json"));
            area = pkg.name;
            rows.add("library", area, own.has(area));
            dependencies(pkg, rows.add);
        }
        if (existsSync(join(path, "package-lock.json"))) {
            locked(await manifest(join(path, "package-lock.json")), rows.add);
        }
        const native = join(path, "pixi.toml");
        if (area === "@tsonic/gpu" || existsSync(native)) {
            pixi(await read(native), area, rows.add);
        }
        await sources(join(path, "src"), area, rows.add);
    }
    report(context, rows);
});

test("package discovery includes new libraries and reports half a package", () => {
    assert.equal(packageRoot("libs/test", ["architecture"]), null);
    assert.deepEqual(packageRoot("libs/new", ["src", "package.json"]), { name: "libs/new", manifest: true });
    assert.deepEqual(packageRoot("libs/common", ["src"]), { name: "libs/common", manifest: false });
    assert.deepEqual(packageRoot("libs/common", ["src", "package.json"]), { name: "libs/common", manifest: true });
    assert.throws(() => packageRoot("libs/common", ["package.json"]), /missing src/);
    assert.throws(() => packageRoot("libs/new", ["src"]), /missing package.json/);
    assert.throws(() => packageRoot("libs/new", ["package.json"]), /missing src/);
});
