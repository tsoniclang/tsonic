import { bootstrap } from "../../build/bootstrap.mjs";
import { commandPackage } from "../../build/command-package.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assets, digest, evaluated, image, pack } from "../../reader/packages/assets.mjs";

function project() {
    const folder = temporaryDirectory("assembly reader ");
    const file = join(folder, "app.csproj");
    writeFileSync(file, "");
    return { folder, file };
}

test("restore identifies the project and separates compile and runtime assets", () => {
    const { folder, file } = project();
    const evaluation = JSON.stringify({
        Properties: { RuntimeIdentifier: "" },
        Items: { PackageReference: [], PackageVersion: [] },
    });
    assert.throws(() => assets(file, "net11.0", evaluation), /project\.assets\.json.*dotnet restore/);
    const location = join(folder, "obj/project.assets.json");
    mkdirSync(dirname(location));
    const data = {
        project: { restore: { projectPath: file } },
        packageFolders: { [folder]: {} },
        libraries: { "Lib/1": { type: "package", path: "lib" } },
        targets: { "net11.0": { "Lib/1": { compile: { "ref.dll": {} }, runtime: { "run.dll": {} } } } },
    };
    mkdirSync(join(folder, "lib"));
    for (const name of ["ref.dll", "run.dll"]) {
        writeFileSync(join(folder, "lib", name), "bytes");
    }
    writeFileSync(location, JSON.stringify(data));
    assert.deepEqual(assets(file, "net11.0", evaluation), [
        location,
        "compile",
        "Lib/1",
        realpathSync(join(folder, "lib/ref.dll")),
        "runtime",
        "Lib/1",
        realpathSync(join(folder, "lib/run.dll")),
    ]);
    const linux = JSON.stringify({ ...JSON.parse(evaluation), Properties: { RuntimeIdentifier: "linux-x64" } });
    assert.throws(() => assets(file, "net11.0", linux), /No restored net11\.0\/linux-x64.*dotnet restore/);
    data.targets["net11.0"]["Lib/1"].compile = { "../outside.dll": {} };
    writeFileSync(join(folder, "outside.dll"), "");
    writeFileSync(location, JSON.stringify(data));
    assert.throws(() => assets(file, "net11.0", evaluation), /outside package/);
});

test("input byte budget applies before reading the image", () => {
    const { file } = project();
    writeFileSync(file, Buffer.from([0, 128, 255]));
    assert.throws(() => image(file, 2), /budget/);
    assert.deepEqual([...image(file, 3)], [0, 128, 255]);
    assert.notEqual(digest(image(file, 3)), digest([0, 128, 254]));
});

const client = `
import { Reader } from "./describe";
import { files } from "./paths";

function refused(reader: mut<Reader>, path: string): boolean {
    try { reader.assemblies.add(path, false); }
    catch (error) { return error.message.contains(path); }
    return false;
}

export function main(): void {
    let reader = new Reader(50000000, 1000000);
    if (!refused(reader, files[2])) { throw new Error("truncated input accepted"); }
    reader.assemblies.add(files[0], true);
    reader.assemblies.add(files[1], true);
    let names: string[] = ["File"];
    const methods: string[] = ["Exists", "ReadAllBytes"];
    const library = reader.read("System.IO", names, methods);
    if (!library.error.isEmpty()) { throw new Error(library.error); }
    let found = false;
    for (const item of library.items) {
        if (item.name !== "Exists") { continue; }
        found = item.text === "static Exists(arg0: string | null): boolean;"
            && item.link.method !== 0 && item.link.conversions[0] === "text";
    }
    if (!found || library.references.len() === 0) { throw new Error("missing method or array"); }
    const spans = reader.read("System", ["BitConverter"], ["TryWriteBytes"]);
    let changed = false;
    for (const entry of spans.items) {
        if (!entry.text.contains("mut<Slice<uint8>>")) { continue; }
        for (const fact of entry.facts) {
            if (fact.subject !== "input" || fact.position !== 0 || fact.name !== "writes") { continue; }
            if (fact.value !== "contents" || fact.other !== "contents") { throw new Error("span replaced"); }
            changed = true;
        }
    }
    if (!changed) { throw new Error("missing span writes"); }
    const schema = "System.ComponentModel.DataAnnotations.Schema";
    const tables = reader.marker(schema, "Table");
    const columns = reader.marker(schema, "Column");
    reader.assemblies.add(files[3], true);
    const choices = reader.marker("System.ComponentModel", "DefaultValue");
    let first = "";
    let second = "";
    for (const choice of choices) {
        const item = choice.describe("DefaultValue");
        if (item.text === "export declare function DefaultValue(value: string): void;") { first = item.id; }
        if (item.text === "export declare function DefaultValue(value: int32): void;") { second = item.id; }
    }
    if (first.isEmpty() || second.isEmpty() || first === second) { throw new Error("same-arity overloads"); }
    if (tables[0].sites !== 4 || columns[0].sites !== 384 || tables[0].parameters[0] !== "string") {
        throw new Error("wrong usage");
    }
    const description = columns[0].describe("Column");
    if (description.link.sites !== 384 || description.facts.len() < 4) { throw new Error("named arguments"); }
    reader.assemblies.add(files[4], true);
    const linq: string[] = ["Enumerable"];
    const filters: string[] = ["Where"];
    const rows = reader.read("System.Linq", linq, filters);
    let overlap = false;
    let retained = false;
    for (const entry of rows.items) {
        for (const fact of entry.facts) {
            if (fact.name === "calls" && fact.value === "overlapping") { overlap = true; }
            if (fact.name === "keeps" && fact.value === "yes") { retained = true; }
        }
    }
    if (!overlap || !retained) { throw new Error("missing callback evidence"); }

}
`;

test("read reference images without starting an SDK process", async () => {
    const paths = pack(
        join(process.env.DOTNET_ROOT || join(process.env.HOME, ".dotnet"), "packs"),
        "11.0.0",
        "net11.0",
    );
    const { folder, file } = project();
    writeFileSync(file, "MZ");
    const selected = ["System.Runtime.dll", "System.ComponentModel.Annotations.dll"].map(name => {
        const path = paths.find(p => p.endsWith("/" + name));
        assert.ok(path, name);
        return path;
    });
    selected.push(file);
    const primitive = paths.find(p => p.endsWith("/System.ComponentModel.Primitives.dll"));
    assert.ok(primitive);
    selected.push(primitive);
    const linq = paths.find(p => p.endsWith("/System.Linq.dll"));
    assert.ok(linq);
    selected.push(linq);
    await runReader(folder, selected, client);
});

// The reader is a part of the command. Take its sources and links from the command package.
async function runReader(folder, selected, program) {
    const { sources, links } = await commandPackage(false);
    sources.set("backend/libraries/paths.ts", "export const files: string[] = " + JSON.stringify(selected) + ";\n");
    sources.set("backend/libraries/client.ts", program);
    const out = join(folder, "out");
    await bootstrap("build", sources, links, { "src/backend/libraries/client.ts": ["main"] }, out);
    const manifest = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
    const row = manifest.exports.find(item => item.name === "main");
    assert.ok(row);
    const { main } = await import(pathToFileURL(join(out, row.module)));
    main();
}

function sample(features) {
    const { folder, file } = project();
    writeFileSync(
        file,
        `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
<TargetFramework>net11.0</TargetFramework><AllowUnsafeBlocks>true</AllowUnsafeBlocks>
<Features>${features}</Features></PropertyGroup></Project>`,
    );
    writeFileSync(
        join(folder, "Sample.cs"),
        `using System;
namespace Sample;
public class MemorySizes {
    public static int Count() => 2;
}
public class Values {
    public static int Read(in int x) => x;
    public static int Change(ref int x) => ++x;
    public static int Bytes(Span<byte> xs) => xs.Length;
    public static int Length(ReadOnlySpan<byte> xs) => xs.Length;
    public static int Count() => 2;
    public unsafe static int Flag;
    public unsafe static int Fetch() => 2;
}
public class Items {
    public Cursor GetEnumerator() => new Cursor();
}
public class Cursor : IDisposable {
    public unsafe bool MoveNext() => false;
    public int Current => 1;
    public void Dispose() {}
}
public class SafeItems {
    public SafeCursor GetEnumerator() => new SafeCursor();
}
public class SafeCursor : IDisposable {
    public bool MoveNext() => false;
    public int Current => 1;
    void IDisposable.Dispose() {}
}`,
    );
    writeFileSync(
        join(folder, "Factories.cs"),
        `#nullable enable
namespace Tsonic.Native {
    public interface Owner : System.IDisposable { }
}
namespace Sample {
    public sealed class Resource : Tsonic.Native.Owner {
        public void Dispose() { }
    }
    public sealed class Ticket<T> : Tsonic.Native.Owner {
        public void Dispose() { }
    }
    public sealed class Box<T> { }
    public sealed class Handle { }
    public static class Factories {
        public static Ticket<T> Scalar<T>(uint key) => new();
        public static Ticket<T> Closed<T>(uint key, Handle handle) => new();
        public static Ticket<T> Scoped<T>(uint key, Resource owner) => new();
        public static Ticket<T> Stored<T>(Box<T> box) => new();
    }
}`,
    );
    execFileSync("dotnet", ["build", file, "-m:1", "-p:UseSharedCompilation=false"], { cwd: folder, timeout: 60000 });
    return join(folder, "bin/Debug/net11.0/app.dll");
}

test("the reader checks module rules, method and field markers and implicit iterator steps", async () => {
    const { folder } = project();
    await runReader(
        folder,
        [sample(""), sample("updated-memory-safety-rules")],
        `
import { image } from "./packages/assets";
import { Reader } from "./describe";
import { files } from "./paths";

// A condition that the metadata does not prove has no fact. The source must state it.
function expect(reader: mut<Reader>, owner: string, member: string, value: string): void {
    const rows = reader.read("Sample", [owner], [member]);
    for (const item of rows.items) {
        if (item.name !== member) continue;
        let found = "unknown";
        for (const fact of item.facts) {
            if (fact.name === "requires") found = fact.value;
        }
        if (found !== value) throw new Error(owner + "." + member + " requires " + found);
        return;
    }
    throw new Error("No member " + member + " " + rows.error);
}

function factories(): void {
    let project = new Reader(5000000, 200000);
    const space = "source/factories";
    project.assemblies.source("assembly", false, image(files[0], 5000000));
    project.assemblies.spellings.expose(space, "Sample.Factories", "");
    const rows = project.read(space, ["Factories"], ["Scalar", "Closed", "Scoped", "Stored"]);
    let seen: uint32 = 0;
    for (const item of rows.items) {
        const name = item.name;
        if (name !== "Scalar" && name !== "Closed" && name !== "Scoped" && name !== "Stored") continue;
        if (name === "Stored") {
            if (item.text.contains(", never>")) throw new Error("A generic handle can carry a loan");
        } else {
            const origin = name === "Scoped" ? ", arg1>" : ", never>";
            if (!item.text.contains("origins<") || !item.text.contains(origin)) throw new Error(item.text);
            let inputs: uint32 = 0;
            for (const fact of item.facts) {
                if (fact.subject !== "input" || fact.name !== "escapes") continue;
                const expected = name === "Scoped" && fact.position === 1 ? "result" : "no";
                if (fact.value !== expected) throw new Error(name + " contradicts result sources");
                inputs += 1;
            }
            const count: uint32 = name === "Scalar" ? 1 : 2;
            if (inputs !== count) throw new Error(name + " missing input fact");
        }
        seen += 1;
    }
    if (seen !== 4) throw new Error("Missing factory projection " + rows.error);
}

export function main(): void {
    factories();
    let pinned = new Reader(5000000, 200000);
    pinned.assemblies.add(files[0], true);
    let legacy = new Reader(5000000, 200000);
    legacy.assemblies.add(files[0], false);
    let modern = new Reader(5000000, 200000);
    modern.assemblies.add(files[1], false);
    for (const member of ["Read", "Change", "Bytes", "Length"]) {
        expect(pinned, "Values", member, "unknown");
        expect(modern, "Values", member, "nothing");
    }
    expect(pinned, "MemorySizes", "Count", "nothing");
    expect(legacy, "Values", "Count", "unknown");
    expect(modern, "Values", "Fetch", "required");
    expect(modern, "Values", "Flag", "required");
    expect(modern, "SafeItems", "GetEnumerator", "nothing");
    const rows = modern.read("Sample", ["Items"], ["GetEnumerator"]);
    for (const item of rows.items) if (item.name === "GetEnumerator") throw new Error("Implicit unsafe step");
    for (const omitted of rows.omissions) {
        if (omitted.name === "GetEnumerator" && omitted.reason.contains("MoveNext")) return;
    }
    throw new Error("No reason for the omitted step");
}
`,
    );
});

test("the installed driver returns the program streams and a repeatable command", async () => {
    const { runClient } = await import("./client.mjs");
    const folder = temporaryDirectory("globals client ");
    mkdirSync(join(folder, "src"));
    writeFileSync(
        join(folder, "src/main.ts"),
        `import { console } from "js:console";
export function main(): void { console.log("client"); }`,
    );
    const result = await runClient(
        folder,
        process.env.TSONIC_GLOBALS_NATIVE ?? join(import.meta.dirname, "../../../../libs/modules/js/native"),
    );
    assert.equal(result.ok, true, result.errors + result.output);
    assert.equal(result.code, 0);
    assert.equal(result.output, "client\n");
    assert.equal(result.errors, "");
    const output = join(folder, "out/csharp");
    const manifest = JSON.parse(readFileSync(join(output, "manifest.json"), "utf8"));
    const units = manifest.files.filter(file => file.endsWith(".cs"));
    assert.ok(units.some(file => file.startsWith("generated/")));
    for (const file of units) {
        assert.doesNotMatch(file, /(?:^|\/)(?:Broker|Registry|Executor|Execution|Outcome|Registration)\.cs$/);
        const source = readFileSync(join(output, file), "utf8");
        assert.doesNotMatch(
            source,
            /\b(?:class|struct|record)\s+@?(?:Broker|Registry|Executor|Execution|Registration)\b/,
            file,
        );
    }
    const [command, ...args] = result.command;
    assert.equal(execFileSync(command, args, { cwd: folder, timeout: 15000, encoding: "utf8" }), result.output);
});

test("the installed driver separates a failed build from a deliberate nonzero client exit", async () => {
    const { runClient } = await import("./client.mjs");
    const provider =
        process.env.TSONIC_NODE_NATIVE ?? join(import.meta.dirname, "../../../../libs/modules/node/native");
    for (const accepted of [true, false]) {
        const folder = temporaryDirectory("node client ");
        mkdirSync(join(folder, "src"));
        writeFileSync(
            join(folder, "src/main.ts"),
            `import { setExitCode } from "node:process";
export function main(): void { setExitCode(${accepted ? "3" : "absentValue"}); }`,
        );
        const result = await runClient(folder, provider);
        assert.equal(result.ok, accepted, result.errors + result.output);
        assert.equal(result.code, accepted ? 3 : "build", result.errors + result.output);
        if (!accepted) {
            assert.equal(result.buildCode, 1);
            assert.match(result.errors + result.output, /main.ts/);
        }
    }
});

function nativeAssets(app, query = "") {
    const { file, folder } = project();
    cpSync(fileURLToPath(new URL("../../reader/packages/assets.cs", import.meta.url)), join(folder, "Assets.cs"));
    writeFileSync(
        file,
        '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net11.0</TargetFramework></PropertyGroup></Project>',
    );
    writeFileSync(
        join(folder, "Program.cs"),
        `using System;
using static backend_libraries_packages_assets;
var query = Console.In.ReadToEnd();
var rows = assets(args[0], "net11.0", query.Length == 0 ? evaluated(args[0], "")[7] : query);
Console.Write(string.Join("\\n",rows));`,
    );
    const run = execFileSync("dotnet", ["run", "--project", file, "-c", "Release", "--", app], {
        cwd: folder,
        timeout: 60000,
        encoding: "utf8",
        input: query,
    });
    return run.split("\n");
}

test("NativeAOT restore keeps SDK packages outside the project requirements in both hosts", () => {
    const { file, folder } = project();
    writeFileSync(
        file,
        `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
        <TargetFramework>net11.0</TargetFramework><OutputType>Exe</OutputType><PublishAot>true</PublishAot>
    </PropertyGroup></Project>`,
    );
    execFileSync("dotnet", ["restore", file, "-p:NuGetAudit=false"], { cwd: folder, timeout: 60000 });
    const rows = assets(file, "net11.0", evaluated(file, "")[7]);
    const { dependencies } = JSON.parse(readFileSync(rows[0], "utf8")).project.frameworks["net11.0"];
    for (const name of ["Microsoft.DotNet.ILCompiler", "Microsoft.NET.ILLink.Tasks"]) {
        assert.equal(dependencies[name].autoReferenced, true);
    }
    assert.deepEqual(nativeAssets(file), rows);
    for (let i = 1; i < rows.length; i += 3) {
        assert.ok(!["required", "restored"].includes(rows[i]), rows[i + 1]);
    }
});

test("native and bootstrap hosts pass the same current and restored package requirements to the reader", () => {
    const { folder } = project();
    const fixture = join(folder, "fixture");
    mkdirSync(fixture);
    const app = join(fixture, "User.csproj");
    writeFileSync(app, "<Project/>");
    mkdirSync(join(fixture, "obj"));
    const record = {
        restore: { projectPath: app },
        frameworks: {
            "net11.0": {
                dependencies: {
                    Keep: { target: "Package", version: "[1.0.0, )", autoReferenced: false },
                    Old: { target: "Package", version: "[3.0.0, )" },
                    Implicit: { target: "Package", version: "[2.0.0, )", autoReferenced: true },
                },
            },
        },
    };
    mkdirSync(join(fixture, "lib"));
    for (const name of ["compile.dll", "runtime.dll"]) {
        writeFileSync(join(fixture, "lib", name), "bytes");
    }
    writeFileSync(
        join(fixture, "obj/project.assets.json"),
        JSON.stringify({
            project: record,
            packageFolders: { [fixture]: {} },
            libraries: { "Keep/2": { type: "package", path: "lib" } },
            targets: {
                "net11.0": { "Keep/2": { compile: { "compile.dll": {} }, runtime: { "wrong.dll": {} } } },
                "net11.0/linux-x64": { "Keep/2": { compile: { "wrong.dll": {} }, runtime: { "runtime.dll": {} } } },
            },
        }),
    );
    const query = JSON.stringify({
        Properties: { RuntimeIdentifier: "linux-x64" },
        Items: {
            PackageReference: [
                { Identity: "Keep", Version: "1.0.0", VersionOverride: "2.0.0" },
                { Identity: "New" },
                { Identity: "Implicit", Version: "2.0.0", IsImplicitlyDefined: "true" },
            ],
            PackageVersion: [{ Identity: "New", Version: "3.0.0" }],
        },
    });
    const expected = [
        join(fixture, "obj/project.assets.json"),
        "central",
        "New",
        "3.0.0",
        "required",
        "Keep",
        "2.0.0",
        "required",
        "New",
        "",
        "restored",
        "Keep",
        "[1.0.0, )",
        "restored",
        "Old",
        "[3.0.0, )",
        "compile",
        "Keep/2",
        realpathSync(join(fixture, "lib/compile.dll")),
        "runtime",
        "Keep/2",
        realpathSync(join(fixture, "lib/runtime.dll")),
    ];
    assert.deepEqual(assets(app, "net11.0", query), expected);
    assert.deepEqual(nativeAssets(app, query), expected);
});

test("socket signatures keep both IList identities and generic parameters", async () => {
    const paths = pack(
        join(process.env.DOTNET_ROOT || join(process.env.HOME, ".dotnet"), "packs"),
        "11.0.0",
        "net11.0",
    );
    const selected = ["System.Runtime.dll", "System.Collections.dll", "System.Net.Sockets.dll"].map(name => {
        const file = paths.find(path => path.endsWith("/" + name));
        assert.ok(file, name);
        return file;
    });
    await runReader(
        project().folder,
        selected,
        `
import { Reader } from "./describe";
import { files } from "./paths";

export function main(): void {
    let reader = new Reader(50000000, 1000000);
    for (const file of files) reader.assemblies.add(file, true);
    const surface = reader.read("System.Net.Sockets", ["Socket"], ["Receive", "Select"]);
    if (!surface.error.isEmpty()) throw new Error(surface.error);
    let lists = "";
    let buffers = "";
    for (const ref of surface.references) {
        if (ref.link.owner === "System.Collections.IList") lists = ref.name;
        if (ref.link.owner === "System.Collections.Generic.IList\\u00601") buffers = ref.name;
    }
    if (lists.isEmpty() || buffers.isEmpty() || lists === buffers) throw new Error("IList identities");
    let selected = false;
    let received = false;
    for (const item of surface.items) {
        if (item.name === "Select" && item.text.contains(lists + " | null")) selected = true;
        if (item.name === "Receive" && item.text.contains(buffers + "<")) received = true;
    }
    if (!selected || !received) throw new Error("inconsistent use of aliases");
    const generic = reader.read("System.Collections.Generic", ["List"], ["Add"]);
    for (const item of generic.items) {
        if (item.name === "Add" && item.text.contains("T0")) return;
    }
    throw new Error("type variable projected as metadata name");
}
`,
    );
});
