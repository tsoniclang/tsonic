import { endpointApplication } from "../support/executor.mjs";
import { processApplication } from "../support/process-slot.mjs";
import { application, moduleSource } from "../support/project.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

const declarations = `import { attr, native } from "lang:attributes";
attr(native({runtime:"timer.start", thread:"program", requires:"nothing", reenters:false,
    fails:true, failslater:true, failsclose:true}));
export declare function schedule(delay: uint32, referenced: boolean): Task<void>;
attr(native({runtime:"diagnostics.stack", thread:"program", requires:"nothing", reenters:false, fails:true}));
export declare function frames(): string;
attr(native({runtime:"loop.slot", thread:"program", requires:"nothing", reenters:true, fails:true,
    callsThroughResult:"none", types:[{takes:"any"}]}),
    {create:native({keeps:false,calls:["during"],accepts:"passes"})});
export declare function current<T>(create: owned<() => T>): Shared<T>;
attr(native({runtime:"task.suspend", thread:"program", requires:"nothing", reenters:true,
    fails:true, failslater:true, failsclose:true}), {
    register:native({keeps:false,calls:["during"],accepts:"native"}),
    detach:native({keeps:true,calls:["later"],accepts:"native"})
});
export declare function pause(register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>,
    detach: owned<() => void>): Task<void>;
attr(native({runtime:"task.microtask", thread:"program", requires:"nothing", reenters:false, fails:true}),
    {callback:native({keeps:true,calls:["later"],accepts:"native"})});
export declare function enqueue(callback: owned<() => void>): void;
attr(native({runtime:"failure.host", thread:"any", requires:"nothing", reenters:false, fails:true, ends:false}), {
    kind:native({escapes:"no"}), code:native({escapes:"no"}), message:native({escapes:"no"}), place:native({escapes:"no"})
});
export declare function fail(kind: uint32 | null, code: int32 | string | null, message: string, place: string): never;
attr(native({runtime:"failure.damaged", thread:"any", requires:"nothing", reenters:false, fails:false, ends:false}),
    {message:native({escapes:"no"})});
export declare function damaged(message: string): never;
`;

const program = `import { schedule, frames, current, pause, enqueue, fail, damaged } from "./roles";
class State {
    readonly total: Mutex<int32>;
    constructor() { this.total = new Mutex<int32>(0); }
}
function add(n: int32): int32 {
    const state = current<State>(() => new State());
    using hold = state.value.total.lock();
    hold.value += n;
    return hold.value;
}
function check(code: int32 | string | null): void {
    try { fail(0, code, "failure", "check"); }
    catch (error) { if (error.message === "failure") return; }
    throw new Error("failure payload lost");
}
export async function main(): Task<void> {
    add(10);
    if (add(0) !== 10 || frames().isEmpty) throw new Error("slot");
    enqueue(() => { add(1); });
    const longest = schedule(4294967295, true);
    const soon = schedule(1, true);
    await schedule(0, true);
    await move(soon);
    await pause((resume) => { resume(null); }, () => { add(2); });
    if (add(0) !== 13) damaged("missing callbacks");
    check(0);
    check("");
    check(null);
}`;

test("checked keys survive renaming, executor detach and borrowed failure alternatives", () => {
    const cwd = mkdtempSync(join(tmpdir(), "checked keys "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "package.json"), '{"private":true}');
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), program);
    writeFileSync(join(cwd, "src/roles.ts"), declarations);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    assert.match(moduleSource(cwd), /Fault\.Host\(/);
    assert.equal(existsSync(join(cwd, "out/csharp/generated/ForeignCalls.cs")), false);
    assert.equal(existsSync(join(cwd, "out/csharp/Tsonic.targets")), false);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
});


const endpointProgram = `import { Socket, SocketType, ProtocolType, AddressFamily } from "System.Net.Sockets";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { File, FileMode, FileAccess, FileShare, FileOptions, RandomAccess } from "System.IO";
import { Endpoint, Lease, standard, close, adopt, file as resourceOf } from "support:io";
function inspect(lease: Lease): int64 {
    const resource: borrow<SafeFileHandle | Socket> = resourceOf(lease);
    if (is<SafeFileHandle>(resource)) return RandomAccess.GetLength(resource);
    return -1;
}
function hold(port: Endpoint): void {
    const lease = port.acquire();
    close(port);
    if (lease.descriptor() < 0 || inspect(lease) === 0) throw new Error("lost live file");
    try { port.acquire(); }
    catch (error) { return; }
    throw new Error("acquire after close");
}
export function main(): void {
    const output = standard(1);
    const lease = output.acquire();
    if (lease.descriptor() !== 1) throw new Error("wrong descriptor");
    close(output);
    const socket = new Socket(AddressFamily.InterNetwork(), SocketType.Dgram(), ProtocolType.Udp());
    const ownedSocket = adopt(socket);
    hold(ownedSocket);
    const h = File.OpenHandle("src/main.ts", FileMode.Open, FileAccess.Read, FileShare.Read, FileOptions.None);
    const file = adopt(h);
    hold(file);
    close(file);
    if (!h.IsClosed()) throw new Error("lost close");
}
`;

test("a live endpoint lease delays retirement and projects only its exact closed payload", () => {
    const cwd = mkdtempSync(join(tmpdir(), "checked owner "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "package.json"), '{"private":true}');
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), endpointProgram);
    endpointApplication(cwd);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
    execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    assert.match(moduleSource(cwd), /LocalEndpoint\.Adopt/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--no-restore", "--disable-build-servers"], {cwd, timeout: 60000});
    endpointApplication(cwd, true);
    writeFileSync(join(cwd, "src/main.ts"), endpointProgram.replace(/    const resource:[^}]+/, "    resourceOf(lease); return 1;\n"));
    const bad = spawnSync(process.execPath, [entry, "build"], {cwd, timeout: 60000, encoding: "utf8"});
    assert.equal(bad.status, 1);
    assert.match(bad.stderr + bad.stdout, /CSHARP_LINK.*leased resource differs/);
});

test("the selected broker follows only the reachable registration identity", () => {
    const cwd = mkdtempSync(join(tmpdir(), "checked wait "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "package.json"), '{"private":true}');
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    const main = join(cwd, "src/main.ts");
    writeFileSync(main, "export function main(): void {}");
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const build = () => execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    const holder = join(cwd, "out/csharp/generated/Broker.cs");
    const runtime = join(cwd, "out/csharp/runtime/async/Readiness.cs");
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
    build();
    assert.equal(existsSync(holder), false);
    assert.equal(existsSync(runtime), false);
    endpointApplication(cwd);
    writeFileSync(main, `import { standard, close } from "support:io";
import { next } from "support:table";
function live(): boolean { return true; }
export async function main(): Task<void> {
    const port = standard(1);
    try {
        await next(port, true, live);
        await next(port, false, live);
    } finally { close(port); }
}`);
    build();
    assert.equal(existsSync(holder), true);
    assert.equal(existsSync(runtime), false);
    moduleSource(cwd);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--no-restore", "--disable-build-servers"], {cwd, timeout: 60000});
});

test("process slots share by closed type across aliases and workers and retry failed factories", () => {
    const cwd = processApplication();
    writeFileSync(join(cwd, "src/main.ts"), `
import { keep, other, pooled } from "./lib";
class State { readonly n: int32; constructor(n: int32) { this.n = n; } }
class Peer { readonly n: int32; constructor(n: int32) { this.n = n; } }
function fail(): State { throw new Error("failed"); }
function recurse(): State { const nested = keep<State>(fail); return new State(nested.value.n); }
function attempt(): boolean {
    try { keep<State>(recurse); }
    catch (e) { return e.message === "Recursive process slot creation"; }
    return false;
}
function worker(value: owned<int32>): int32 { return other<State>(fail).value.n + value; }
export async function main(): Task<void> {
    if (!attempt()) throw new Error("recursion");
    let failed = false;
    try { other<State>(fail); }
    catch (e) { failed = e.message === "failed"; }
    if (!failed) throw new Error("failure");
    const state = keep<State>(() => new State(17));
    const peer = keep<Peer>(() => new Peer(25));
    if (state.value.n + peer.value.n !== 42) throw new Error("identity");
    const result = await pooled<int32>(() => worker(5));
    if (result !== 22 || other<State>(fail).value.n !== 17) throw new Error("worker");
}`);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    assert.match(moduleSource(cwd), /ProcessCells\.S\d+\.Get/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
});

const claimDeclaration = `import { attr, native } from "lang:attributes";
attr(native({runtime:"failure.claim", thread:"any", requires:"nothing", reenters:false, fails:false}),
    {error:native({escapes:"no",writes:["contents","none"]})});
export declare function claim(error: mut<Error>): boolean;`;

test("failure claim needs no reached host factory and distinguishes equal messages", () => {
    const cwd = mkdtempSync(join(tmpdir(), "failure claim "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/roles.ts"), claimDeclaration);
    writeFileSync(join(cwd, "src/main.ts"), `import { claim } from "./roles";
export function main(): void {
    let first = new Error("same");
    let second = new Error("same");
    if (!claim(first) || claim(first)) throw new Error("repeat");
    if (!claim(second) || claim(second) || first.message !== second.message) throw new Error("identity");
}`);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
});

function failureProject() {
    const cwd = mkdtempSync(join(tmpdir(), "failure detail "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "package.json"), JSON.stringify({private: true, dependencies: {"runtime-support": "1.0.0"}}));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    const lib = join(cwd, "node_modules/runtime-support/src");
    writeFileSync(join(lib, "access.ts"), `import type { Detail } from "./problem";
${claimDeclaration}
attr(native({runtime:"failure.detail", thread:"any", requires:"nothing", reenters:false, fails:false}),
    {error:native({escapes:"no"})});
export declare function inspect(error: Error): Detail | null;`);
    writeFileSync(join(cwd, "src/roles.ts"), declarations);
    return cwd;
}

test("failure detail reads checked ordinal order and preserves zero, empty text and absence after rethrow", () => {
    const cwd = failureProject();
    writeFileSync(join(cwd, "src/main.ts"), `
import { inspect, claim } from "support:access";
import { Missing, Taken } from "support:problem";
import { fail } from "./roles";
function raise(kind: uint32 | null, code: int32 | string | null): void {
    try { fail(kind, code, "original", "probe"); }
    catch (error) {
        let report = move(error);
        inspect(report);
        if (!claim(report)) throw new Error("initial claim");
        throw move(report);
    }
}
function check(kind: uint32 | null, code: int32 | string | null): void {
    try { raise(kind, code); }
    catch (error) {
        let report = move(error);
        if (claim(report)) throw new Error("offered twice");
        const result = inspect(report);
        if (report.message !== "original") throw new Error("message");
        if (kind === null) {
            if (result !== null) throw new Error("unexpected detail");
            return;
        }
        if (result === null || inspect(report) === null) throw new Error("missing detail");
        if (kind === 0 && !is<Missing>(result.kind)) throw new Error("first");
        if (kind === 1 && !is<Taken>(result.kind)) throw new Error("second");
        const native = result.nativeCode;
        if (code === null) {
            if (native !== null) throw new Error("unexpected code");
        } else if (is<int32>(code)) {
            if (!is<int32>(native) || native !== code) throw new Error("number");
        } else if (!is<string>(native) || native !== code) throw new Error("text");
        return;
    }
    throw new Error("missing failure");
}
export function main(): void {
    check(0, 0);
    check(1, "");
    check(0, null);
    check(null, null);
    if (inspect(new Error("ordinary")) !== null) throw new Error("fabricated");
}`);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    assert.match(moduleSource(cwd), /Exception\.Detail/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
});

test("pointer casts preserve every address bit without raw access or a native dependency", () => {
    const cwd = mkdtempSync(join(tmpdir(), "typed cast "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "package.json"), '{"private":true}');
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/address.ts"), `import { attr, native } from "lang:attributes";
attr(native({runtime:"pointer.Pointer", category:"handle", identity:true, types:[{takes:"any"}]}), {
    change:native({runtime:"pointer.cast", thread:"any", requires:"nothing", reenters:false,
        fails:false, types:[{takes:"any"}], receiver:{}})
});
export declare class Address<T extends Plain> implements ImplicitlyCopyable {
    change<U extends Plain>(): Address<U>;
}`);
    writeFileSync(join(cwd, "src/main.ts"), `import { Address } from "./address";
function bytes(p: Address<uint32>): Address<uint8> { return p.change<uint8>(); }
function check(p: Address<uint32> | null): void {
    if (p !== null && bytes(p).change<uint32>() !== p) throw new Error("address");
}
export function main(): void { check(null); }`);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    assert.equal(existsSync(join(cwd, "out/csharp/Tsonic.targets")), false);
    assert.equal(existsSync(join(cwd, "out/csharp/generated/RawStorage.cs")), false);
    const source = moduleSource(cwd);
    assert.match(source, /RawAddress<byte> N\d+\(in RawAddress<uint> a0\)/);
    assert.match(source, /return new\(a0\.Address\);/);
    assert.equal(existsSync(join(cwd, "out/csharp/generated/ForeignCalls.cs")), false);
    writeFileSync(join(cwd, "Probe.cs"), `using Tsonic.Generated;
class Probe {
    static void Main() {
        foreach (nint address in new nint[] { 0, 1, -1, nint.MinValue, nint.MaxValue }) {
            var p = new RawAddress<uint>(address);
            if (M0.bytes(p).Address != address) throw new System.Exception();
            if (!p.Same(new RawAddress<uint>(address)) || p.Same(new RawAddress<uint>(~address)))
                throw new System.Exception();
        }
        System.Console.WriteLine("address check passed");
    }
}`);
    const result = execFileSync("dotnet", ["run", "--project", "Example.csproj", "-p:StartupObject=Probe",
        "-p:AllowUnsafeBlocks=false", "--disable-build-servers"], {cwd, timeout: 60000, encoding: "utf8"});
    assert.match(result, /address check passed/);
});

test("CLR object inputs, enum values, native integers and explicit cursors keep their metadata", () => {
    const cwd = mkdtempSync(join(tmpdir(), "CLR projections "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "package.json"), '{"private":true}');
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), `import { Environment, Object } from "System";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { IPAddress, IPEndPoint } from "System.Net";
import { AddressFamily } from "System.Net.Sockets";
export function main(): void {
    const handle = new SafeFileHandle(int64(-1), false);
    try { if (!handle.IsInvalid()) throw new Error("IntPtr"); }
    finally { handle.Dispose(); }
    const ip = IPAddress.Parse("127.0.0.1");
    if (ip.Equals(new Object())) throw new Error("object input");
    const point = new IPEndPoint(ip, 0);
    const family = point.AddressFamily();
    if (family !== AddressFamily.InterNetwork() || family.ToString() !== "InterNetwork") throw new Error("enum");
    const address = point.Serialize();
    address.set(3, 17);
    if (address.get(3) !== 17) throw new Error("indexer");
    const unknown = new AddressFamily(int32(1000));
    if (unknown !== new AddressFamily(int32(1000)) || unknown === family) throw new Error("value");
    const variables = Environment.GetEnvironmentVariables();
    const entries = variables.GetEnumerator();
    let count: int32 = 0;
    while (entries.MoveNext()) {
        if (entries.Key().asString() === null) throw new Error("key");
        count += 1;
    }
    if (count !== variables.Count()) throw new Error("inherited property");
}`);
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    assert.match(moduleSource(cwd), /checked\(\(nint\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", "--disable-build-servers"], {cwd, timeout: 60000});
});
