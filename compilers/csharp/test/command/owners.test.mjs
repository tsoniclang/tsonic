import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

const supplier = contract => `namespace probe;
public struct Grant${contract}
{
    private static int open, ended;
    private int id, uses;
    public static Grant Open(int id) { ++open; return new Grant { id = id }; }
    public static int Balance() => open * 100 + ended;
    public void Use() => ++uses;
    public readonly int Uses() => uses;
    public static void Twice(ref Grant grant) { grant.Use(); grant.Use(); }
    public static int Read(in Grant grant) => grant.uses;
    public static int Keep(int offset, Grant grant) { End(ref grant); return offset + grant.uses; }
    private static void End<T>(ref T item) where T : struct, System.IDisposable => item.Dispose();
    public void Dispose() 
    {
        if (id == 0) throw new System.InvalidOperationException("vacant");
        ++ended;
        var last = id;
        id = 0;
        if (last == 9) throw new System.InvalidOperationException("end");
    }
}`;

const declarations = `import { attr, native } from "lang:attributes";
import { mut, owned } from "lang:ownership";
import { Grant as NativeGrant } from "./grant.cs";
attr(native({ binds: NativeGrant, category: "owner", release: "platform" }), {
    Use: native({ receiver: { escapes: "no", writes: ["contents", "none"] }, thread: "any", requires: "nothing", fails: false }),
    Uses: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false }),
});
export declare class Grant { Use(this: mut<Grant>): void; Uses(): int32; }
attr(native({ binds: NativeGrant.Open, thread: "any", requires: "nothing", fails: false }));
export declare function open(id: int32): Grant;
attr(native({ binds: NativeGrant.Balance, thread: "any", requires: "nothing", fails: false }));
export declare function balance(): int32;
attr(native({ binds: NativeGrant.Twice, thread: "any", requires: "nothing", fails: false }), { grant: native({ escapes: "no", writes: ["contents", "none"] }) });
export declare function twice(grant: mut<Grant>): void;
attr(native({ binds: NativeGrant.Read, thread: "any", requires: "nothing", fails: false }), { grant: native({ escapes: "no" }) });
export declare function read(grant: Grant): int32;
attr(native({ binds: NativeGrant.Keep, thread: "any", requires: "nothing", fails: false }));
export declare function keep(offset: int32, grant: owned<Grant>): int32;
`;

const program = `import { mut, owned } from "lang:ownership";
import { balance, Grant, keep, open, read, twice } from "./grant";
class Holder { grant: Grant; constructor(grant: owned<Grant>) { this.grant = move(grant); } }
function check(actual: int32, expected: int32): void { if (actual !== expected) { throw new Error("grant"); } }
function change(grant: mut<Grant>): void { grant.Use(); }
function local(leave: boolean): int32 {
    let grant = open(1);
    grant.Use();
    change(grant);
    if (leave) { return grant.Uses(); }
    twice(grant);
    return read(grant);
}
function field(): int32 {
    let holder = new Holder(open(2));
    twice(holder.grant);
    change(holder.grant);
    return holder.grant.Uses();
}
// The old owner fails at its end. The new one is installed all the same and ends with the local.
function replaced(): void {
    let grant = open(9);
    grant.Use();
    grant = open(5);
    grant.Use();
}
function replacedField(holder: mut<Holder>): void { holder.grant = open(6); }
function refused(run: () => void): void {
    let failed = false;
    try { run(); } catch (error) { failed = true; }
    if (!failed) { throw new Error("missing failure"); }
}
function failing(): void { let grant = open(3); grant.Use(); throw new Error("exit"); }
export function main(): void {
    check(local(true), 2); check(balance(), 101);
    check(local(false), 4); check(balance(), 202);
    check(field(), 3); check(balance(), 303);
    try { failing(); } catch (error) { check(balance(), 404); }
    check(keep(13, open(4)), 13); check(balance(), 505);
    refused(replaced); check(balance(), 707);
    refused(() => {
        let holder = new Holder(open(9));
        replacedField(holder);
    });
    check(balance(), 909);
}`;

function project(name, contract, explicit = false) {
    const cwd = temporaryDirectory(name);
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    // The negative case must compile as CLR source. A method named Dispose alone
    // does not satisfy the interface constraint checked by the linker.
    const source = supplier(contract);
    const text = contract ? source : source.replace("End(ref grant);", "grant.Dispose();");
    const hidden = text.replace("public void Dispose()", "void System.IDisposable.Dispose()");
    writeFileSync(join(cwd, "src/grant.cs"), explicit ? hidden : text);
    writeFileSync(join(cwd, "src/grant.ts"), declarations);
    writeFileSync(join(cwd, "src/main.ts"), program);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [entry, "build"], { cwd, encoding: "utf8", timeout: 60000 });
    return { cwd, status: result.status, report: result.stdout + result.stderr };
}

test("a native struct owner stays inline, is lent by reference and ends once on each exit", () => {
    const { cwd, status, report } = project("struct owner ", " : global::Tsonic.Native.Owner");
    assert.equal(status, 0, report);
    const text = moduleSource(cwd) + readFileSync(join(cwd, "out/csharp/generated/Types0.cs"), "utf8");
    assert.match(text, /ForeignValue<global::@?probe\.@?Grant>/);
    assert.doesNotMatch(text, /Runtime\.Foreign\b|\(global::System\.IDisposable\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("a stated owner needs IDisposable and no name of our own interface", () => {
    for (const explicit of [false, true]) {
        const { cwd, status, report } = project("disposable struct ", " : global::System.IDisposable", explicit);
        assert.equal(status, 0, report);
        execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
            cwd,
            timeout: 90000,
        });
    }
    const { status, report } = project("endless struct ", "");
    assert.notEqual(status, 0);
    assert.match(report, /CSHARP_LINK[^\n]*Grant has an end, and its native type does not implement IDisposable\./);
});

// FileStream inherits IDisposable from Stream. A second open of the same file fails while the first is held.
// AsyncFlowControl is a struct whose second end throws, and without its end the flow stays suppressed.
test("a class and a struct of .NET itself end exactly once", () => {
    const cwd = temporaryDirectory("framework owners ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/system.cs"),
        `using System.IO;
using System.Threading;
public static class Native {
    public static FileStream Open(string path) => new(path, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
    public static int Size(FileStream file) => (int)file.Length;
    public static AsyncFlowControl Suppress() => ExecutionContext.SuppressFlow();
    public static bool Suppressed(in AsyncFlowControl control) => ExecutionContext.IsFlowSuppressed();
    public static bool Flows() => !ExecutionContext.IsFlowSuppressed();
}`,
    );
    writeFileSync(
        join(cwd, "src/system.ts"),
        `import { attr, native } from "lang:attributes";
import { FileStream } from "System.IO";
import { AsyncFlowControl } from "System.Threading";
import { Native } from "./system.cs";
attr(native({ binds: FileStream, category: "owner", release: "platform" }));
export declare class Stream {}
attr(native({ binds: AsyncFlowControl, category: "owner", release: "platform" }));
export declare class Suppression {}
attr(native({ binds: Native.Open, thread: "any", requires: "nothing", fails: true }));
export declare function open(path: string): Stream;
attr(native({ binds: Native.Size, thread: "any", requires: "nothing", fails: true }), { file: native({ escapes: "no" }) });
export declare function size(file: Stream): int32;
attr(native({ binds: Native.Suppress, thread: "any", requires: "nothing", fails: true }));
export declare function suppress(): Suppression;
attr(native({ binds: Native.Suppressed, thread: "any", requires: "nothing", fails: false }), { control: native({ escapes: "no" }) });
export declare function suppressed(control: Suppression): boolean;
attr(native({ binds: Native.Flows, thread: "any", requires: "nothing", fails: false }));
export declare function flows(): boolean;
`,
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { flows, open, size, Stream, suppress, suppressed, Suppression } from "./system";
import { owned } from "lang:ownership";
class Holder { stream: Stream; constructor(stream: owned<Stream>) { this.stream = move(stream); } }
function check(value: boolean): void { if (!value) { throw new Error("owner"); } }
function read(leave: boolean): int32 {
    const holder = new Holder(open("held.bin"));
    let refused = false;
    try { const second = open("held.bin"); } catch (error) { refused = true; }
    check(refused);
    if (leave) { throw new Error("leave"); }
    return size(holder.stream);
}
function pass(control: owned<Suppression>): void { check(suppressed(control)); }
export function main(): void {
    check(read(false) === 0);
    try { read(true); } catch (error) { check(error.message === "leave"); }
    check(size(open("held.bin")) === 0);
    { const control = suppress(); check(!flows()); }
    check(flows());
    pass(suppress());
    check(flows());
}`,
    );
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [entry, "build"], { cwd, encoding: "utf8", timeout: 60000 });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const text = moduleSource(cwd) + readFileSync(join(cwd, "out/csharp/generated/Types0.cs"), "utf8");
    assert.match(text, /ForeignValue<global::@?System\.@?Threading\.@?AsyncFlowControl>/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});
