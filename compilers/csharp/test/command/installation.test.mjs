import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { delimiter, join, relative, resolve } from "node:path";
import test from "node:test";
import { application, sdkTargets } from "../support/project.mjs";

const installation = process.env.TSONIC_CSHARP_INSTALL;
test(
    "installed compiler uses its own runtime from another folder without Node",
    {
        skip: !installation && "requires a staged native installation",
    },
    () => {
        const cwd = temporaryDirectory("installed csharp ");
        const home = resolve(installation);
        const command = join(home, "bin/tsonic-csharp");
        // MSBuild evaluates the SDK even for an application with no imports.
        const tools = temporaryDirectory("sdk only ");
        const sdk = process.env.PATH.split(delimiter)
            .map(dir => join(dir, "dotnet"))
            .find(file => {
                try {
                    accessSync(file, constants.X_OK);
                    return true;
                } catch {
                    return false;
                }
            });
        assert.ok(sdk, "The .NET SDK must be installed");
        symlinkSync(realpathSync(sdk), join(tools, "dotnet"));
        const env = { HOME: cwd, PATH: tools, LC_ALL: "C" };
        assert.equal(spawnSync("node", ["--version"], { cwd, env, timeout: 5000 }).error?.code, "ENOENT");
        const run = action => execFileSync(command, [action], { cwd, env, timeout: 90000 });
        run("new");
        application(cwd);
        writeFileSync(
            join(cwd, "src/main.ts"),
            'export function main(): void { if ("x" !== "x") throw new Error("text comparison"); }',
        );
        run("check");
        run("build");
        const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
        const version = readFileSync(join(home, "share/tsonic-csharp/version"), "utf8").trim();
        assert.equal(manifest.program, "tsonic-csharp " + version);
        assert.ok(!manifest.files.includes("runtime/text/Scalars.cs"));
        assert.ok(!manifest.files.includes("runtime/text/Format.cs"));
        assert.ok(!JSON.stringify(manifest).includes(home));
    },
);

test("the prepared SDK inspector works without invoking csc in check or build", async () => {
    const { runtimeSources } = await import("../../build/target.mjs");
    const cwd = temporaryDirectory("inspection ");
    const runtime = temporaryDirectory("runtime ");
    const command = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const invoke = (action, env) =>
        spawnSync(process.execPath, [command, action], { cwd, env, encoding: "utf8", timeout: 60000 });
    const tools = temporaryDirectory("traced sdk ");
    writeFileSync(
        join(tools, "dotnet"),
        '#!/bin/sh\nprintf "%s\\n" "$1" >> "$CALLS"\nPATH="$ORIGINAL" exec dotnet "$@"\n',
        { mode: 0o755 },
    );
    const env = {
        ...process.env,
        TSONIC_CSHARP_RUNTIME: relative(cwd, runtime),
        ORIGINAL: process.env.PATH,
        CALLS: join(cwd, "calls"),
        PATH: tools + delimiter + process.env.PATH,
    };
    assert.equal(invoke("new", env).status, 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { attr, native } from "lang:attributes";
import { main as ProviderApi } from "./main.cs";
attr(native({binds:ProviderApi.read,thread:"any",requires:"nothing",fails:false,reenters:false}));
declare function read(): int32;
export function main(): void { const n = read(); }`,
    );
    writeFileSync(join(cwd, "src/main.cs"), "public static class main { public static int read() => 7; }");
    const missing = invoke("check", env);
    assert.equal(missing.status, 1);
    assert.match(missing.stdout + missing.stderr, /CSHARP_PROJECT.*Fields\.dll.*[Rr]einstall/);
    await runtimeSources(runtime);
    const assembly = join(runtime, "inspection/Fields.dll");
    const before = readFileSync(assembly);
    assert.equal(before.toString("ascii", 0, 2), "MZ");
    for (const action of ["check", "build"]) {
        const result = invoke(action, env);
        assert.equal(result.status, 0, result.stdout + result.stderr);
    }
    assert.deepEqual(readFileSync(assembly), before);
    // The build reads what the check stored about the assemblies. It asks only MSBuild again.
    assert.deepEqual(readFileSync(env.CALLS, "utf8").trim().split("\n"), ["msbuild", "msbuild", "exec", "msbuild"]);
});

test("the manifest records the portable compile image and the runtime image deployed by the SDK", () => {
    const cwd = temporaryDirectory("csharp runtime graph ");
    const feed = join(cwd, "node_modules");
    const env = { ...process.env, NUGET_PACKAGES: join(cwd, "cache") };
    const run = (command, args) => execFileSync(command, args, { cwd, env, timeout: 60000, encoding: "utf8" });
    const hash = file =>
        createHash("sha256")
            .update(readFileSync(join(cwd, file)))
            .digest("hex");
    const rid = "linux-x64";
    const runtime = "node_modules/runtime/bin/Release/net11.0/Probe.dll";
    for (const image of ["runtime", "portable"]) {
        const folder = join(feed, image);
        mkdirSync(folder, { recursive: true });
        const project = join(folder, "Probe.csproj");
        const pack = image === "portable";
        writeFileSync(
            join(folder, "Api.cs"),
            `namespace Probe; public static class Tools { public static int Read() => ${pack ? 1 : 2}; }`,
        );
        writeFileSync(
            project,
            `<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup><TargetFramework>net11.0</TargetFramework><Features>updated-memory-safety-rules</Features></PropertyGroup>
${pack ? `<ItemGroup><None Include="../../${runtime}" Pack="true" PackagePath="runtimes/${rid}/lib/net11.0/"/></ItemGroup>` : ""}
</Project>`,
        );
        run("dotnet", [
            pack ? "pack" : "build",
            project,
            "-c",
            "Release",
            "--source",
            feed,
            ...(pack ? ["-o", feed] : []),
        ]);
    }
    application(cwd, { restore: false });
    const file = join(cwd, "Example.csproj");
    writeFileSync(
        file,
        readFileSync(file, "utf8")
            .replace(
                "</PropertyGroup>",
                `<RuntimeIdentifier>${rid}</RuntimeIdentifier><SelfContained>false</SelfContained><UseAppHost>false</UseAppHost></PropertyGroup>`,
            )
            .replace("</ItemGroup>", '<PackageReference Include="Probe" Version="1.0.0"/></ItemGroup>'),
    );
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Tools } from "Probe";
export function main(): void { if (Tools.Read() !== 2) throw new Error("portable"); }`,
    );
    run("dotnet", ["restore", file, "--source", feed]);
    run(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"]);
    run("dotnet", ["build", file, "-c", "Release", "--no-restore", ...sdkTargets(cwd)]);
    const { references, runtimeId } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    const compile = hash("node_modules/portable/bin/Release/net11.0/Probe.dll");
    const deployed = hash(`bin/Release/net11.0/${rid}/Probe.dll`);
    assert.equal(runtimeId, rid);
    assert.equal(deployed, hash(runtime));
    assert.notEqual(compile, deployed);
    assert.deepEqual(
        references.filter(row => row.origin === "package/Probe/1.0.0").map(row => [row.role, row.digest]),
        [
            ["compile", compile],
            ["runtime", deployed],
        ],
    );
});

test("closed task links distinguish creation, validation on delivery and owner disposal", () => {
    const cwd = temporaryDirectory("csharp phases ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    const put = (file, text) => writeFileSync(join(cwd, "src", file), text);
    function link(type, native, body, later, close) {
        put(
            "main.ts",
            `import { read } from "./probe";
export async function main(): Task<void> { const result = await read(); }`,
        );
        put(
            "probe.ts",
            `import { attr, native } from "lang:attributes";
import { probe as Api, probe_Item as NativeItem } from "./probe.cs";
attr(native({binds:NativeItem,category:"owner", release:"platform"}),
    {constructor:native({thread:"program",requires:"nothing",fails:false})});
export declare class Item { private constructor(); }
attr(native({binds:Api.read,thread:"program",requires:"nothing",fails:false,failslater:${later},failsclose:${close}}));
export declare function read(): Task<${type}>;`,
        );
        put(
            "probe.cs",
            `using System.Threading.Tasks;
public static class probe {
    public sealed class Item : System.IDisposable { public void Dispose() {} }
    public static Task<${native}> read() => Task.FromResult(${body});
}`,
        );
        const result = spawnSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], {
            cwd,
            timeout: 60000,
            encoding: "utf8",
        });
        if (result.error) {
            throw result.error;
        }
        return result;
    }
    for (const [type, native, body, edge] of [
        ["string", "string", '"hello"', "failslater"],
        ["int32[2]", "int[]", "new int[]{1,2}", "failslater"],
        ["Item", "Item", "new Item()", "failsclose"],
    ]) {
        const bad = link(type, native, body, edge === "failsclose", edge === "failslater");
        assert.equal(bad.status, 1, bad.stderr);
        assert.match(bad.stdout + bad.stderr, new RegExp("main.ts.*CSHARP_LINK.*read.*" + edge));
    }
    const ok = link("int32", "int", "42", false, false);
    assert.equal(ok.status, 0, ok.stderr);
    const out = join(cwd, "out/csharp");
    const files = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8")).files;
    const code = files
        .filter(path => path.startsWith("generated/"))
        .map(file => readFileSync(join(out, file), "utf8"))
        .join("\n");
    assert.match(code, /\.Import\(.*read\(\), static x => x, false\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a native task with no delivery for a late disposal failure is refused at its external use", () => {
    const cwd = temporaryDirectory("csharp adopted owner ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { read } from "./probe";
export function main(): void {
    try { const work = read(); }
    catch (e) { if (e.message === "owner") return; }
    throw new Error("missing owner error");
}`,
    );
    writeFileSync(
        join(cwd, "src/probe.ts"),
        `import { attr, native } from "lang:attributes";
import { probe as Api, probe_Item as NativeItem } from "./probe.cs";
attr(native({binds:NativeItem,category:"owner", release:"platform"}),
    {constructor:native({thread:"program",requires:"nothing",fails:false})});
export declare class Item { private constructor(); }
attr(native({binds:Api.read,thread:"program",requires:"nothing",fails:false,failslater:false,failsclose:true}));
export declare function read(): Task<Item>;`,
    );
    writeFileSync(
        join(cwd, "src/probe.cs"),
        `using System.Threading.Tasks;
public static class probe {
    public sealed class Item : System.IDisposable {
        public void Dispose() => throw new System.InvalidOperationException("owner");
    }
    public static Task<Item> read() => Task.FromResult(new Item());
}`,
    );
    const built = spawnSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], {
        cwd,
        timeout: 60000,
        encoding: "utf8",
    });
    assert.equal(built.status, 1, built.stderr);
    assert.match(built.stdout + built.stderr, /main.ts.*CSHARP_LINK.*read.*late release.*delivery/);
});

function loopProject(source, exports) {
    const cwd = temporaryDirectory("csharp loop ");
    application(cwd, { restore: false });
    const put = (file, text) => writeFileSync(join(cwd, file), text);
    mkdirSync(join(cwd, "src"));
    put("src/main.ts", source);
    const config = exports
        ? { targets: { csharp: { exports: { "src/main.ts": exports } } } }
        : { main: "src/main.ts", targets: ["csharp"] };
    put("tsonic.json", JSON.stringify(config));
    if (exports) {
        const manifest = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"));
        put("package.json", JSON.stringify({ ...manifest, name: "probe", version: "1.0.0" }));
    }
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], { cwd, timeout: 60000 });
    function build(status = 0) {
        const result = spawnSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], {
            cwd,
            encoding: "utf8",
            timeout: 60000,
        });
        if (result.error) {
            throw result.error;
        }
        const output = result.stdout + result.stderr;
        assert.equal(result.status, status, output);
        if (status) {
            return output;
        }
        return JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    }
    function run(status = 0) {
        execFileSync("dotnet", ["build", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
            cwd,
            timeout: 90000,
        });
        const result = spawnSync("dotnet", ["bin/Release/net11.0/Example.dll"], {
            cwd,
            encoding: "utf8",
            timeout: 30000,
        });
        if (result.error) {
            throw result.error;
        }
        assert.equal(result.status, status, result.stdout + result.stderr);
        return result;
    }
    return { put, build, run };
}

test("a synchronous application enters main directly without a driver", () => {
    const app = loopProject(`function twice(n: int32): int32 { return n+n; }
export function main(): void {
    if (twice(21) !== 42) { throw new Error("answer"); }
}`);
    const manifest = app.build();
    assert.ok(!Object.hasOwn(manifest, "host"));
    const result = app.run();
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
});

test("a synchronous uncaught error exits with the program status and message", () => {
    const app = loopProject('export function main(): void { throw new Error("synchronous failure"); }');
    app.build();
    assert.equal(app.run(1).stderr, "Error: synchronous failure\n");
});

test("only a demanding library export takes the caller's executor and shares its slots", () => {
    const project = loopProject(
        `import { executor, slot } from "common:threads";
function indirect(seed: int32): int32 {
    const value = seed;
    const owner = slot<int32>(executor, move((): int32 => value));
    return owner.value;
}
export function run(seed: int32): int32 { return indirect(seed); }
export function pure(): int32 { return 17; }`,
        ["run", "pure"],
    );
    const manifest = project.build();
    assert.ok(!Object.hasOwn(manifest, "host"));
    const demand = manifest.exports.find(row => row.name === "run");
    const pure = manifest.exports.find(row => row.name === "pure");
    assert.equal(pure.executor, null);
    assert.equal(demand.executor, "global::@Tsonic.@Platform.@Executor");
    project.put(
        "Client.cs",
        `using System;
using Executor = ${demand.executor};
class Client {
    static void Main() {
        if (${pure.type}.${pure.method}() != 17) { throw new Exception("pure"); }
        using (var first = new Executor()) {
            first.enter(caller => {
                if (${demand.type}.${demand.method}(caller, 31) != 31) { throw new Exception("create"); }
                if (${demand.type}.${demand.method}(caller, 32) != 31) { throw new Exception("share"); }
            });
        }
        using (var second = new Executor()) {
            second.enter(caller => {
                if (${demand.type}.${demand.method}(caller, 33) != 33) { throw new Exception("isolate"); }
            });
        }
    }
}`,
    );
    const result = project.run();
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
});

test("a C export may reach an any-thread source operation but cannot require the program thread", () => {
    const project = loopProject(
        `import { attr, cname } from "lang:attributes";
import { get } from "./Provider";
attr(cname("read_number"));
export function read(): int32 { return get(); }`,
        ["read"],
    );
    project.put("src/Provider.cs", "namespace probe; public static class Provider { public static int get() => 1; }");
    const declare = thread =>
        project.put(
            "src/Provider.ts",
            `import { attr, native } from "lang:attributes";
import { Provider as ProviderApi } from "./Provider.cs";
attr(native({binds:ProviderApi.get,thread:"${thread}",requires:"nothing",fails:false}));
export declare function get(): int32;`,
        );
    declare("program");
    assert.match(project.build(1), /CSHARP_ATTRIBUTE.*cname/);
    declare("any");
    assert.ok(!Object.hasOwn(project.build(), "host"));
});
