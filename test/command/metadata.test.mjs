import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { application } from "../support/project.mjs";

function project(settings) {
    const cwd = mkdtempSync(join(tmpdir(), "csharp metadata "));
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify(settings));
    return cwd;
}

function build(cwd, source, expected = 0) {
    writeFileSync(join(cwd, "src/main.ts"), source);
    const command = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [command, "build"], { cwd, timeout: 60000, encoding: "utf8" });
    if (result.error) throw result.error;
    const report = result.stdout + result.stderr;
    assert.equal(result.status, expected, report);
    return report;
}

test("a CLR client sees deprecation on its method, data type, property and handle", () => {
    const cwd = project({ targets: { csharp: { exports: { "src/main.ts": ["old", "fresh", "create"] } } } });
    build(cwd, `attr(deprecated("data"), { n: deprecated("field") });
class Data { n: int32; constructor(n: int32) { this.n = n; } }
attr(deprecated("handle"));
class Ticket { @drop end(this: mut<Ticket>): void {} }
attr(deprecated("method"));
export function old(): Data { return new Data(3); }
export function fresh(): { n: int32 } { return { n: 5 }; }
export function create(): Ticket { return new Ticket(); }`);
    const { exports } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    writeFileSync(join(cwd, "Probe.cs"), `using System;
using System.Reflection;
using Api = ${exports[0].type};
class Probe {
    static string? Message(MemberInfo member) => member.GetCustomAttribute<ObsoleteAttribute>()?.Message;
    public static void Main() {
        var old = typeof(Api).GetMethod("old")!;
        var fresh = typeof(Api).GetMethod("fresh")!;
        var ticket = typeof(Api).GetMethod("create")!.ReturnType;
        if (Message(old) != "method" || Message(old.ReturnType) != "data"
            || Message(old.ReturnType.GetProperty("n")!) != "field" || Message(ticket) != "handle")
            throw new Exception("missing public metadata");
        if (Message(fresh) != null || Message(fresh.ReturnType) != null
            || Message(fresh.ReturnType.GetProperty("n")!) != null) throw new Exception("leaked metadata");
    }
}`);
    execFileSync("dotnet", ["run", "-c", "Release", "--project", "Example.csproj"], { cwd, timeout: 60000 });
});

test("a property-only request permits whole values and refuses an address or a field-only marker", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    execFileSync("dotnet", ["restore", "Example.csproj"], { cwd, timeout: 60000 });
    const property = "attr({ n: NotifyParentProperty(true) });";
    const field = "attr({ n: NonSerialized() });";
    const source = (attributes, edit) => `import { NotifyParentProperty } from "System.ComponentModel";
import { NonSerialized } from "System";
${attributes}
class Box { n: int32; constructor(n: int32) { this.n = n; } }
function put(x: mut<int32>): void { x = 8; }
export function main(): void {
    let x = new Box(4);
    ${edit}
    if (x.n !== 8) throw new Error("property store");
}`;
    build(cwd, source(property, "x.n = 8;"));
    const types = readFileSync(join(cwd, "out/csharp/generated/Types0.cs"), "utf8");
    assert.match(types, /NotifyParentPropertyAttribute\(true\)\] internal int f0 \{ get; set; \}/);
    execFileSync("dotnet", ["run", "-c", "Release", "--project", "Example.csproj"], { cwd, timeout: 60000 });
    assert.match(build(cwd, source(property, "put(x.n);"), 1), /CSHARP_ATTRIBUTE/);
    for (const order of [[field, property], [property, field]]) {
        assert.match(build(cwd, source(order.join("\n"), "x.n = 8;"), 1), /CSHARP_ATTRIBUTE/);
    }
});

test("a control character in a source path cannot be a native module reference", { skip: process.platform === "win32" }, () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    const worker = "wo\u0001rker";
    writeFileSync(join(cwd, "src", worker + ".ts"), "export function value(): int32 { return other(); } function other(): int32 { return 5; }");
    build(cwd, `import { value } from "./${worker}"; export function main(): void { if (value() !== 5) throw new Error("value"); }`);
    const { files } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    const units = files.filter(file => file.startsWith("generated/M_")).map(file => readFileSync(join(cwd, "out/csharp", file), "utf8"));
    assert.ok(units.some(text => text.includes(worker + ".ts")));
});
