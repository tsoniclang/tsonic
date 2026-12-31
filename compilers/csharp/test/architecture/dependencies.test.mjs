// HLD 9 and LLD 8. Only the build inputs and the projects we supply are in scope.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempDisposableSync,
    readFileSync,
    readdirSync,
    realpathSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import test from "node:test";
import { dependency, host, root } from "../../build/command-package.mjs";
import { assemble, inspectorReferences } from "../../build/target.mjs";
import { installProviders } from "../support/project.mjs";

const workspace = process.env.TSONIC_WORKSPACE ?? resolve("../..");
const providers = [
    ["node-native", process.env.TSONIC_NODE_NATIVE ?? join(workspace, "libs/modules/node/native")],
    ["globals-native", process.env.TSONIC_GLOBALS_NATIVE ?? join(workspace, "libs/modules/js/native")],
];
const ours = new Map([
    ["@tsonic/csharp", root],
    ["@tsonic/host", host],
    ["@tsonic/javascript", dependency("javascript", "compilers/js")],
    ["@tsonic/node-js", dependency("node-js", "libs/modules/node/js")],
    ["@tsonic/globals-js", join(workspace, "libs/modules/js/js")],
    ["@tsonic/platform-js", dependency("platform-js", "libs/platform/js")],
    ...providers.map(([name, path]) => ["@tsonic/" + name, path]),
    ["@tsonic/common", join(workspace, "libs/common")],
    ["@tsonic/platform-csharp", join(workspace, "libs/platform/csharp")],
    ["@tsonic/service", process.env.TSONIC_SERVICE ?? join(workspace, "libs/service")],
]);

// Follow the other platform links in common and service without making
// another compiler's development dependencies C# build roots.
const indirect = new Map([
    ["@tsonic/platform-rust", join(workspace, "libs/platform/rust")],
    ["@tsonic/platform-mojo", join(workspace, "libs/platform/mojo")],
    ["@tsonic/rust", join(workspace, "compilers/rust")],
]);

// These components belong to the selected .NET SDK. Match whole identities, never prefixes.
const packages = new Set(["Microsoft.DotNet.ILCompiler", "Microsoft.NET.ILLink.Tasks"]);
for (const rid of ["linux-x64", "osx-arm64"]) {
    packages.add("Microsoft.AspNetCore.App.Runtime." + rid);
    packages.add("Microsoft.NETCore.App.Runtime." + rid);
    packages.add("Microsoft.NETCore.App.Runtime.NativeAOT." + rid);
    packages.add("runtime." + rid + ".Microsoft.DotNet.ILCompiler");
}

class Inventory {
    lines = new Set();
    violations = new Set();
    add(line, allowed) {
        this.lines.add(line);
        if (!allowed) {
            this.violations.add(line);
        }
    }
}

const json = file => JSON.parse(readFileSync(file, "utf8"));

function assets(list, data, projects, cwd) {
    for (const [identity, item] of Object.entries(data.libraries)) {
        const id = identity.slice(0, identity.lastIndexOf("/"));
        if (item.type === "project") {
            const path = resolve(cwd, item.msbuildProject);
            list.add("project " + identity, projects.has(realpathSync(path)) && basename(path) === id + ".csproj");
        } else {
            list.add("NuGet " + identity, item.type === "package" && packages.has(id));
        }
    }
    for (const [tfm, info] of Object.entries(data.project.frameworks)) {
        for (const id of Object.keys(info.frameworkReferences ?? {})) {
            list.add("framework " + id + "/" + tfm, id === "Microsoft.NETCore.App");
        }
        for (const { name, version } of info.downloadDependencies ?? []) {
            list.add("download " + name + "/" + version, packages.has(name));
        }
    }
}

function npmPath(folder, name) {
    for (let at = folder; ; at = dirname(at)) {
        const path = join(at, "node_modules", name);
        if (existsSync(join(path, "package.json"))) {
            return path;
        }
        if (at === dirname(at)) {
            return null;
        }
    }
}

function javascript(list) {
    const seen = new Set();
    const queue = [...ours].map(([name, path]) => ({ name, path, build: true }));
    for (const { name, path, build, tool } of queue) {
        const folder = realpathSync(path);
        const info = json(join(folder, "package.json"));
        const known = ours.get(name) ?? indirect.get(name);
        const allowed = tool
            ? name === "typescript" && info.version === "6.0.3"
            : known !== undefined && folder === realpathSync(known);
        list.add("npm " + info.name + "@" + info.version, info.name === name && allowed);
        if (seen.has(folder)) {
            continue;
        }
        seen.add(folder);
        const requests = {
            ...info.dependencies,
            ...info.peerDependencies,
            ...info.optionalDependencies,
            ...(build ? info.devDependencies : {}),
        };
        for (const child of Object.keys(requests)) {
            const input =
                (build ? ours.get(child) : null) ?? npmPath(folder, child) ?? indirect.get(child) ?? ours.get(child);
            if (input) {
                const tool =
                    build &&
                    child === "typescript" &&
                    ((name === "@tsonic/host" &&
                        info.devDependencies?.[child] === "6.0.3" &&
                        !info.dependencies?.[child]) ||
                        (name === "@tsonic/javascript" &&
                            info.dependencies?.[child] === "6.0.3" &&
                            !info.devDependencies?.[child])) &&
                    !info.peerDependencies?.[child] &&
                    !info.optionalDependencies?.[child];
                queue.push({ name: child, path: input, build: false, tool });
            } else if (!info.optionalDependencies?.[child] && !info.peerDependenciesMeta?.[child]?.optional) {
                list.add("missing " + name + " -> " + child, false);
            }
        }
    }
}

function native(list, folder) {
    for (const row of readdirSync(folder, { recursive: true, withFileTypes: true })) {
        if (!row.isFile()) {
            continue;
        }
        const path = join(row.parentPath, row.name);
        if (/\.(?:so(?:\.\d+)*|dylib|dll|a|lib)$/i.test(row.name)) {
            list.add("asset " + path.slice(folder.length + 1), false);
        }
        if (!row.name.endsWith(".cs")) {
            continue;
        }
        const source = readFileSync(path, "utf8");
        for (const [, value] of source.matchAll(
            /\b(?:DllImport|LibraryImport)(?:Attribute)?\s*\(\s*("[^"]+"|[\w.]+)/g,
        )) {
            if (value.startsWith('"')) {
                list.add("native " + value, false);
            } else {
                const names = [...source.matchAll(/\bconst\s+string\s+(\w+)\s*=\s*("[^"]+")/g)]
                    .filter(([, id]) => id === value)
                    .map(([, , text]) => text);
                for (const lib of names.length ? names : [value]) {
                    list.add("native " + lib, false);
                }
            }
        }
    }
}

function restored(list, folder, allowed) {
    const data = json(join(folder, "obj/project.assets.json"));
    assets(list, data, allowed, folder);
    for (const file of readdirSync(folder).filter(name => /\.(csproj|props|targets)$/.test(name))) {
        const project = readFileSync(join(folder, file), "utf8");
        for (const [, kind, value] of project.matchAll(
            /<(Reference|NativeReference|NativeLibrary|Analyzer|COMReference)\s+[^>]*?Include\s*=\s*["']([^"']+)["']/gi,
        )) {
            list.add(kind + " " + value, false);
        }
    }
}

async function projects(list, folder) {
    const app = join(folder, "app");
    mkdirSync(app);
    installProviders(app, providers);
    const stage = join(app, "node_modules/@tsonic");
    const names = providers.map(([name]) => name);
    const allowed = new Set();
    for (const name of names) {
        native(list, join(stage, name));
    }
    const command = join(folder, "command");
    await assemble(command, join(stage, "node-native"));
    const links = json(join(command, "package.json")).dependencies;
    assert.deepEqual(Object.keys(links).sort(), [
        "@tsonic/common",
        "@tsonic/csharp",
        "@tsonic/globals-native",
        "@tsonic/node-native",
        "@tsonic/platform-csharp",
        "@tsonic/service",
    ]);
    for (const [name, version] of Object.entries(links)) {
        const info = json(join(command, "node_modules", name, "package.json"));
        assert.equal(info.name, name);
        assert.equal(info.version, version);
    }
    const roots = [
        [app, "Example"],
        [command, "Command"],
    ];
    for (const [cwd, name] of roots) {
        assert.doesNotMatch(readFileSync(join(cwd, name + ".csproj"), "utf8"), /<ProjectReference\b/i);
        execFileSync("dotnet", ["restore", name + ".csproj", "--disable-build-servers"], {
            cwd,
            timeout: 90_000,
            maxBuffer: 1_000_000,
        });
        restored(list, cwd, allowed);
    }
}

test("Node and globals are installed as source packages without SDK references", () => {
    const folder = mkdtempDisposableSync(join(tmpdir(), "tsonic-native-inputs-"));
    try {
        installProviders(folder.path, providers);
        const manifest = json(join(folder.path, "package.json"));
        for (const [name] of providers) {
            assert.ok(manifest.dependencies["@tsonic/" + name]);
            const target = join(folder.path, "node_modules/@tsonic", name);
            assert.equal(json(join(target, "package.json")).name, "@tsonic/" + name);
            assert.ok(json(join(target, "tsonic.json")).targets.includes("csharp"));
            assert.ok(existsSync(join(target, "src")));
        }
        assert.ok(manifest.dependencies["@tsonic/csharp"]);
        assert.equal(json(join(folder.path, "node_modules/@tsonic/csharp/package.json")).tsonic.target, "csharp");
        assert.doesNotMatch(readFileSync(join(folder.path, "Example.csproj"), "utf8"), /<ProjectReference\b/i);
    } finally {
        folder.remove();
    }
});

test("command assembly names the missing generated service and its build input", async () => {
    const folder = mkdtempDisposableSync(join(tmpdir(), "tsonic-service-input-"));
    const previous = process.env.TSONIC_SERVICE;
    try {
        const app = join(folder.path, "app");
        mkdirSync(app);
        installProviders(app, providers);
        const stage = join(app, "node_modules/@tsonic");
        const service = join(folder.path, "service");
        mkdirSync(service);
        copyFileSync(join(root, "../../libs/service/package.json"), join(service, "package.json"));
        process.env.TSONIC_SERVICE = service;
        await assert.rejects(
            assemble(join(folder.path, "command"), join(stage, "node-native")),
            /Missing generated @tsonic\/service.*TSONIC_SERVICE.*libs\/service\/build\/build\.mjs/,
        );
    } finally {
        if (previous === undefined) {
            delete process.env.TSONIC_SERVICE;
        } else {
            process.env.TSONIC_SERVICE = previous;
        }
        folder.remove();
    }
});

test("the compiler, runtime and supplied projects use only approved dependencies", async t => {
    const list = new Inventory();
    javascript(list);
    list.add("Node " + process.version, true);
    const sdk = execFileSync("dotnet", ["--version"], { encoding: "utf8", timeout: 30_000 }).trim();
    list.add(".NET SDK " + sdk, sdk === "11.0.100");
    const { compiler, references } = await inspectorReferences();
    for (const file of compiler) {
        list.add(
            "Roslyn " + file,
            file === "Microsoft.CodeAnalysis.dll" || file === "Microsoft.CodeAnalysis.CSharp.dll",
        );
    }
    for (const file of references) {
        list.add("Microsoft.NETCore.App.Ref/11.0.0 " + file, true);
    }
    for (const dir of ["src", "runtime", "host", "reader", "command"]) {
        native(list, join(root, dir));
    }
    const folder = mkdtempDisposableSync(join(tmpdir(), "tsonic-csharp-deps-"));
    try {
        await projects(list, folder.path);
    } finally {
        folder.remove();
    }
    for (const line of [...list.lines].sort()) {
        t.diagnostic(line);
    }
    assert.deepEqual([...list.violations].sort(), []);
});

test("the resolved closure rejects an indirect package even with a Microsoft-like name", () => {
    const list = new Inventory();
    const libraries = {
        "Microsoft.NET.ILLink.Tasks/11.0.0": { type: "package" },
        "Microsoft.Other/1.0": { type: "package" },
    };
    assets(
        list,
        {
            libraries,
            project: { frameworks: { net11: { downloadDependencies: [{ name: "Unexpected", version: "1.0" }] } } },
        },
        new Set(),
        root,
    );
    assert.deepEqual([...list.violations], ["NuGet Microsoft.Other/1.0", "download Unexpected/1.0"]);
});
