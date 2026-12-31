import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

const program = `import { start as schedule } from "common:executor/timer";
import { suspend as pause } from "common:tasks/subscription";
import { microtask as enqueue } from "common:executor/loop";
import { stack as frames, raise as fail } from "common:host-failure";
function check(code: int32 | string | null): void {
    try { fail(0, code, "failure", "check"); }
    catch (error) { if (error.message === "failure") { return; } }
    throw new Error("failure payload lost");
}
export async function main(): Task<void> {
    if (frames() === "") { throw new Error("stack"); }
    enqueue(() => {});
    const longest = schedule(4294967295, true);
    const soon = schedule(1, true);
    await schedule(0, true);
    await move(soon);
    await pause((resume) => { resume(null); }, () => {});
    check(0);
    check("");
    check(null);
}`;

test("checked keys survive renaming, executor detach and borrowed failure alternatives", () => {
    const cwd = temporaryDirectory("checked keys ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), program);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], { cwd, timeout: 60000 });
    assert.match(moduleSource(cwd), /Fault\.Host\(/);
    assert.equal(existsSync(join(cwd, "out/csharp/runtime/async/Alarm.cs")), false);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

function platformProject(cwd) {
    application(cwd);
    const path = join(cwd, "package.json");
    const manifest = JSON.parse(readFileSync(path, "utf8"));
    manifest.dependencies["@tsonic/platform-csharp"] = "*";
    writeFileSync(path, JSON.stringify(manifest));
}

const endpointProgram = `import { Socket, SocketType, ProtocolType, AddressFamily } from "System.Net.Sockets";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { File, FileMode, FileAccess, FileShare, FileOptions, RandomAccess } from "System.IO";
import { Endpoint, Lease, standard, close, adopt, file as resourceOf } from "platform:io";
function inspect(lease: Lease): int64 {
    const resource: borrow<SafeFileHandle | Socket> = resourceOf(lease);
    if (is<SafeFileHandle>(resource)) { return RandomAccess.GetLength(resource); }
    return -1;
}
function hold(port: Endpoint): void {
    const lease = port.acquire();
    close(port);
    if (lease.descriptor() < 0 || inspect(lease) === 0) { throw new Error("lost live file"); }
    try { port.acquire(); }
    catch (error) { return; }
    throw new Error("acquire after close");
}
export function main(): void {
    const output = standard(1);
    const lease = output.acquire();
    if (lease.descriptor() !== 1) { throw new Error("wrong descriptor"); }
    close(output);
    const socket = new Socket(AddressFamily.InterNetwork, SocketType.Dgram, ProtocolType.Udp);
    const ownedSocket = adopt(socket);
    hold(ownedSocket);
    const h = File.OpenHandle("src/main.ts", FileMode.Open, FileAccess.Read, FileShare.Read, FileOptions.None);
    const file = adopt(h);
    hold(file);
    if (!h.IsClosed()) { throw new Error("lost close"); }
}
`;

test("a live endpoint lease delays retirement and projects only its exact closed payload", () => {
    const cwd = temporaryDirectory("checked owner ");
    mkdirSync(join(cwd, "src"));
    platformProject(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), endpointProgram);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], { cwd, timeout: 60000 });
    assert.match(moduleSource(cwd), /@Io\.@adoptFile\(/);
    execFileSync(
        "dotnet",
        ["run", "--project", "Example.csproj", "--no-restore", "--disable-build-servers", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
    // The actual SDK method returns a borrowed file. A socket description
    // must fail at linking even when the caller discards the union.
    const path = join(cwd, "node_modules/@tsonic/platform-csharp/src/io.ts");
    const source = readFileSync(path, "utf8");
    assert.ok(source.includes("binds: NativeLease.file"));
    const wrong = source.replace("binds: NativeLease.file", "binds: NativeLease.socket");
    assert.notEqual(wrong, source);
    writeFileSync(path, wrong);
    const discard = endpointProgram.replace(
        /    const resource:[\s\S]*?return -1;\n/,
        "    resourceOf(lease);\n    return 1;\n",
    );
    assert.notEqual(discard, endpointProgram);
    writeFileSync(join(cwd, "src/main.ts"), discard);
    const bad = spawnSync(process.execPath, [entry, "build"], { cwd, timeout: 60000, encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr + bad.stdout, /CSHARP_LINK/);
});

test("the common broker uses the selected subscription without a generated broker", () => {
    const cwd = temporaryDirectory("checked wait ");
    mkdirSync(join(cwd, "src"));
    platformProject(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    const main = join(cwd, "src/main.ts");
    writeFileSync(main, "export function main(): void {}");
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const build = () => execFileSync(process.execPath, [entry, "build"], { cwd, timeout: 60000 });
    const holder = join(cwd, "out/csharp/generated/Broker.cs");
    const runtime = join(cwd, "out/csharp/runtime/async/Readiness.cs");
    build();
    assert.equal(existsSync(holder), false);
    assert.equal(existsSync(runtime), false);
    writeFileSync(
        main,
        `import { standard, close } from "platform:io";
import { readyWhile as next } from "common:executor/broker";
function live(): boolean { return true; }
export async function main(): Task<void> {
    const port = standard(1);
    try {
        await next(port, true, live);
        const input = standard(0);
        try { await next(input, false, live); } finally { close(input); }
    } finally { close(port); }
}`,
    );
    build();
    assert.equal(existsSync(holder), false);
    assert.equal(existsSync(runtime), false);
    assert.match(moduleSource(cwd), /Registration\.Start\(/);
    execFileSync(
        "dotnet",
        ["run", "--project", "Example.csproj", "--no-restore", "--disable-build-servers", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
});

test("failure claim needs no reached host factory and distinguishes equal messages", () => {
    const cwd = temporaryDirectory("failure claim ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { claim } from "common:host-failure";
export function main(): void {
    let first = new Error("same");
    let second = new Error("same");
    if (!claim(first) || claim(first)) { throw new Error("repeat"); }
    if (!claim(second) || claim(second) || first.message !== second.message) { throw new Error("identity"); }
}`,
    );
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], { cwd, timeout: 60000 });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

function failureProject() {
    const cwd = temporaryDirectory("failure detail ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    return cwd;
}

test("failure detail uses the common host categories and preserves zero, empty text and absence after rethrow", () => {
    const cwd = failureProject();
    writeFileSync(
        join(cwd, "src/main.ts"),
        `
import { hostFailure as inspect, claim, NotFound, AlreadyExists, Other, raise as fail } from "common:host-failure";
function raise(kind: uint32 | null, code: int32 | string | null): void {
    try { fail(kind, code, "original", "probe"); }
    catch (error) {
        let report = move(error);
        inspect(report);
        if (!claim(report)) { throw new Error("initial claim"); }
        throw move(report);
    }
}
function check(kind: uint32 | null, code: int32 | string | null): void {
    try { raise(kind, code); }
    catch (error) {
        let report = move(error);
        if (claim(report)) { throw new Error("offered twice"); }
        const result = inspect(report);
        if (report.message !== "original") { throw new Error("message"); }
        if (kind === null) {
            if (result !== null) { throw new Error("unexpected detail"); }
            return;
        }
        if (result === null || inspect(report) === null) { throw new Error("missing detail"); }
        if (kind === 0 && !is<Other>(result.kind)) { throw new Error("other"); }
        if (kind === 1 && !is<NotFound>(result.kind)) { throw new Error("not found"); }
        if (kind === 4 && !is<AlreadyExists>(result.kind)) { throw new Error("already exists"); }
        const native = result.nativeCode;
        if (code === null) {
            if (native !== null) { throw new Error("unexpected code"); }
        } else if (is<int32>(code)) {
            if (!is<int32>(native) || native !== code) { throw new Error("number"); }
        } else if (!is<string>(native) || native !== code) { throw new Error("text"); }
        return;
    }
    throw new Error("missing failure");
}
export function main(): void {
    check(0, 0);
    check(1, "");
    check(4, null);
    check(null, null);
    if (inspect(new Error("ordinary")) !== null) { throw new Error("fabricated"); }
}`,
    );
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], { cwd, timeout: 60000 });
    assert.match(moduleSource(cwd), /@Diagnostics\.@fault\(/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("pointer casts preserve every address bit without raw access or a native dependency", () => {
    const cwd = temporaryDirectory("typed cast ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Pointer as Address } from "common:pointers";
function bytes(p: Address<uint32>): Address<uint8> { return p.cast<uint8>(); }
function check(p: Address<uint32> | null): void {
    if (p !== null && bytes(p).cast<uint32>() !== p) { throw new Error("address"); }
}
export function main(): void { check(null); }`,
    );
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], { cwd, timeout: 60000 });
    if (sdkTargets(cwd).length) {
        // The raw file of the platform package is the only unit of the storage assembly.
        const targets = readFileSync(join(cwd, "out/csharp/Tsonic.targets"), "utf8");
        assert.doesNotMatch(targets, /generated\/RawStorage\.cs/);
        assert.deepEqual(
            [...targets.matchAll(/<_TsonicUnit Include="[^"]*\/([^"/]+)"/g)].map(match => match[1]),
            ["Pointers.cs"],
        );
    }
    assert.equal(existsSync(join(cwd, "out/csharp/generated/RawStorage.cs")), false);
    const source = moduleSource(cwd);
    assert.match(source, /RawAddress<byte> N\d+\(in RawAddress<uint> a0\)/);
    assert.match(source, /return new\(a0\.Address\);/);
    assert.equal(existsSync(join(cwd, "out/csharp/generated/ForeignCalls.cs")), false);
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using Tsonic.Generated;
class Probe {
    static void Main() {
        foreach (nint address in new nint[] { 0, 1, -1, nint.MinValue, nint.MaxValue }) {
            var p = new RawAddress<uint>(address);
            if (global::Tsonic.Generated.Main.Bytes(p).Address != address) { throw new System.Exception(); }
            if (!p.Same(new RawAddress<uint>(address)) || p.Same(new RawAddress<uint>(~address)))
                throw new System.Exception();
        }
        System.Console.WriteLine("address check passed");
    }
}`,
    );
    const result = execFileSync(
        "dotnet",
        [
            "run",
            "--project",
            "Example.csproj",
            ...sdkTargets(cwd),
            "-p:StartupObject=Probe",
            "-p:AllowUnsafeBlocks=false",
            "--disable-build-servers",
        ],
        { cwd, timeout: 60000, encoding: "utf8" },
    );
    assert.match(result, /address check passed/);
});

test("CLR object inputs, enum values, native integers and explicit cursors keep their metadata", () => {
    const cwd = temporaryDirectory("CLR projections ");
    mkdirSync(join(cwd, "src"));
    application(cwd, { restore: false });
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Convert, Environment, Object, Type, TypeCode } from "System";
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
    if (family !== AddressFamily.InterNetwork || family.ToString() !== "InterNetwork") throw new Error("enum");
    const address = point.Serialize();
    address.set(3, 17);
    if (address.get(3) !== 17) throw new Error("indexer");
    const unknown = new AddressFamily(int32(1000));
    if (unknown !== new AddressFamily(int32(1000)) || unknown === family) throw new Error("value");
    const variables = Environment.GetEnvironmentVariables();
    const entries = variables.GetEnumerator();
    let count: int32 = 0;
    while (entries.MoveNext()) {
        const key = entries.Key();
        if (key === null || Type.GetTypeCode(key.GetType()) !== TypeCode.String || Convert.ToString(key) === null) {
            throw new Error("key");
        }
        count += 1;
    }
    if (count !== variables.Count()) throw new Error("inherited property");
}`,
    );
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], { cwd, timeout: 60000 });
    assert.match(moduleSource(cwd), /checked\(\(nint\)/);
    execFileSync(
        "dotnet",
        ["run", "--project", "Example.csproj", "-c", "Release", "--disable-build-servers", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
});
