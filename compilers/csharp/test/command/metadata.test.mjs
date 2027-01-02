import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, utimesSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";
import { project, build, moduleSource, sdkTargets } from "../support/project.mjs";
import { installExecutor } from "../support/executor.mjs";

test("a CLR client sees deprecation on its method, data type, property and handle", () => {
    const cwd = project({ targets: { csharp: { exports: { "src/main.ts": ["old", "fresh", "create"] } } } });
    build(
        cwd,
        `import { drop } from "lang:classes";
import { attr, deprecated } from "lang:attributes";
attr(deprecated("data"), { n: deprecated("field") });
class Data { n: int32; constructor(n: int32) { this.n = n; } }
attr(deprecated("handle"));
class Ticket { @drop end(this: mut<Ticket>): void {} }
attr(deprecated("method"));
export function old(): Data { return new Data(3); }
export function fresh(): { n: int32 } { return { n: 5 }; }
export function create(): Ticket { return new Ticket(); }`,
    );
    const { exports } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
using System.Reflection;
using Api = ${exports[0].type};
class Probe {
    static string? Message(MemberInfo member) => member.GetCustomAttribute<ObsoleteAttribute>()?.Message;
    public static void Main() {
        var old = typeof(Api).GetMethod("Old")!;
        var fresh = typeof(Api).GetMethod("Fresh")!;
        var ticket = typeof(Api).GetMethod("Create")!.ReturnType;
        if (Message(old) != "method" || Message(old.ReturnType) != "data"
            || Message(old.ReturnType.GetProperty("N")!) != "field" || Message(ticket) != "handle")
            throw new Exception("missing public metadata");
        if (Message(fresh) != null || Message(fresh.ReturnType) != null
            || Message(fresh.ReturnType.GetProperty("N")!) != null) throw new Exception("leaked metadata");
    }
}`,
    );
    execFileSync("dotnet", ["run", "-c", "Release", "--project", "Example.csproj", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a property-only request permits whole values and refuses an address or a field-only marker", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    const property = "attr({ n: NotifyParentProperty(true) });";
    const field = "attr({ n: NonSerialized() });";
    const source = (attributes, edit) => `import { attr } from "lang:attributes";
import { NotifyParentProperty } from "System.ComponentModel";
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
    const types = moduleSource(cwd);
    assert.match(types, /NotifyParentPropertyAttribute\(true\)\] internal int _n \{ get; set; \}/);
    execFileSync("dotnet", ["run", "-c", "Release", "--project", "Example.csproj", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
    assert.match(build(cwd, source(property, "put(x.n);"), 1), /CSHARP_ATTRIBUTE/);
    for (const order of [
        [field, property],
        [property, field],
    ]) {
        assert.match(build(cwd, source(order.join("\n"), "x.n = 8;"), 1), /CSHARP_ATTRIBUTE/);
    }
});

test(
    "a control character in a source path cannot be a native module reference",
    { skip: process.platform === "win32" },
    () => {
        const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
        const worker = "wo\u0001rker";
        writeFileSync(
            join(cwd, "src", worker + ".ts"),
            'export function value(): int32 { const n = other(); if (n !== 5) throw new Error("bad value"); return n; } function other(): int32 { return 5; }',
        );
        build(
            cwd,
            `import { value } from "./${worker}"; export function main(): void { if (value() !== 5) throw new Error("value"); }`,
        );
        const { files } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
        const units = files
            .filter(file => file.startsWith("generated/") && file.endsWith(".cs"))
            .map(file => readFileSync(join(cwd, "out/csharp", file), "utf8"));
        assert.ok(units.every(text => !/^\s*#line\b/m.test(text)));
        assert.ok(units.every(text => !text.includes('wo\\U00000001rker.ts"')));
        assert.ok(units.every(text => !text.includes(worker)));
    },
);

function dequeClient() {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    writeFileSync(
        join(cwd, "src/QueueApi.ts"),
        `import { Sequence } from "lang:sequences";
import { attr, native } from "lang:attributes";
import { QueueApi as Api, QueueApi_Deque as NativeDeque } from "./QueueApi.cs";
attr(native({binds:NativeDeque,category:"owner", release:"platform", types:[{takes:"any"}]}), {
    constructor:native({thread:"any", requires:"nothing", fails:false, reenters:false}),
    push:[native({thread:"any", requires:"nothing", fails:false, reenters:false,
        receiver:{escapes:"no",writes:["contents","none"]}}), {item:native({keeps:true})}],
    pop:native({thread:"any", requires:"nothing", fails:false, reenters:false,
        receiver:{escapes:"result",writes:["contents","none"]}})
});
export declare class Deque<T> {
    private items: T[];
    constructor();
    push(this: mut<Deque<T>>, item: owned<T>): void;
    pop(this: mut<Deque<T>>): T | null;
}
attr(native({binds:Api.note,thread:"any",requires:"nothing",fails:false,reenters:false}));
export declare function note(n: int32): void;
attr(native({binds:Api.started,thread:"program",requires:"nothing",fails:false,reenters:false}));
export declare function started(items: owned<Sequence<int32>>): Sequence<int32>;`,
    );
    writeFileSync(
        join(cwd, "src/QueueApi.cs"),
        `using System.Collections.Generic;
public static class QueueApi {
    public static void note(int n) => System.Console.Write(n);
    public static IEnumerator<int> started(IEnumerator<int> items) {
        if (!items.MoveNext()) throw new System.Exception("empty");
        return items;
    }
    public sealed class Deque<T> : System.IDisposable where T : struct {
        private readonly Stack<T> items = new();
        public void push(T value) => items.Push(value);
        public T? pop() => items.TryPop(out var v) ? v : null;
        public void Dispose() => items.Clear();
    }
}`,
    );
    return cwd;
}

test("a generic provider cannot silently discard the checked ends of retained items", () => {
    const mark = `import { drop } from "lang:classes";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop close(this: mut<Mark>): void { note(this.n); }
}`;
    const sequence = `import { Sequence } from "lang:sequences";
function* values(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("closed"); }
}`;
    const imports = 'import { Deque, note, started } from "./QueueApi";\n';
    const push = `q.push(new Mark(1));
    q.push(new Mark(2));
    q.push(new Mark(3));
    const x = q.pop();
    if (x === null || x.n !== 3) throw new Error("pop");`;
    for (const [type, declaration, body] of [
        ["Mark", mark, push],
        ["Mark", mark, ""],
        ["Sequence<int32>", sequence, "q.push(started(values()));"],
    ]) {
        const cwd = dequeClient();
        const message = build(
            cwd,
            `${imports}${declaration}
export function main(): void {
    let q = new Deque<${type}>();
    ${body}
}`,
            1,
        );
        assert.match(message, /main\.ts:\d+:\d+ CSHARP_LINK.*Deque.*retained/);
        assert.equal(existsSync(join(cwd, "out/csharp")), false);
    }
    const cwd = dequeClient();
    build(
        cwd,
        imports +
            `export function main(): void {
    let q = new Deque<int32>();
    q.push(1);
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a framework span writes the caller's bytes without replacing the range", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    build(
        cwd,
        `import { Guid } from "System";
export function main(): void {
    const value = new Guid();
    let data: uint8[] = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16];
    const written = value.TryWriteBytes(data);
    if (!written || data[0] !== 0 || data[15] !== 0) throw new Error("span contents");
}`,
    );
    execFileSync("dotnet", ["run", "--no-restore", "--project", "Example.csproj", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("an omitted span overload keeps its exact input type without a passing mode", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    const source = `import { BitConverter } from "System";
export function main(): void {
    let data: uint8[] = [0, 0, 0, 0];
    const written = BitConverter.TryWriteBytes(data, int32(16843009));
    if (!written || data[0] !== 1 || data[3] !== 1) throw new Error("span contents");
}`;
    assert.match(build(cwd, source.replace("int32(16843009)", "uint16(1)"), 1), /LINK10/);
    build(cwd, source);
    execFileSync("dotnet", ["run", "--no-restore", "--project", "Example.csproj", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a rejected async handle lease leaves no argument cell or earlier lease", () => {
    const cwd = project({ targets: { csharp: { exports: { "src/main.ts": ["create", "see", "drain"] } } } });
    build(
        cwd,
        `import { drop } from "lang:classes";
import { run } from "common:executor/loop";
export function drain(): void { run(); }
class Ticket {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Ticket>): void {}
}
export function create(n: int32): Ticket { return new Ticket(n); }
export async function see(label: string, ticket: Ticket, other: Ticket): Task<int32> {
    if (label === "") throw new Error("empty");
    return ticket.n + other.n;
}`,
    );
    const { exports } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    const source = readFileSync(join(cwd, "out/csharp/generated/Exports.cs"), "utf8");
    assert.match(
        source,
        /using var lease2 = a2\.Encoded_Cell\.Acquire\(false\);[^]*using var lease3 = a3\.Encoded_Cell\.Acquire\(false\);[^]*StringBoundary\.Import\(a1\);[^]*in lease2\.Value, in lease3\.Value/,
    );
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
using Api = ${exports[0].type};
class Probe {
    static void Main() {
        using var owner = new ${exports[1].executor}();
        owner.enter(caller => {
            var pending = Check(caller);
            Api.Drain(caller);
            pending.GetAwaiter().GetResult();
        });
    }
    static async System.Threading.Tasks.Task Check(${exports[1].executor} caller) {
        using var first = Api.Create(2);
        using var second = Api.Create(3);
        if (await Api.See(caller, "ok", first, second) != 5) throw new Exception("read");
        second.Dispose();
        try { await Api.See(caller, "rejected", first, second); throw new Exception("stale"); }
        catch (ObjectDisposedException) {}
        first.Dispose();
    }
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("public Text, CompilerServices and Projection0 keep their names across the CLR boundary", () => {
    const cwd = project({ targets: { csharp: { exports: { "src/main.ts": ["wrap", "unwrap", "pack"] } } } });
    build(
        cwd,
        `class Text {
    value: string;
    constructor(s: owned<string>) { this.value = move(s); }
}
export function wrap(s: owned<string>): Text { return new Text(move(s)); }
export function unwrap(x: Text): string { return x.value.clone(); }
class CompilerServices { text: Text; constructor(t: owned<Text>) { this.text = move(t); } }
class Projection0 { value: CompilerServices; constructor(m: owned<CompilerServices>) { this.value = move(m); } }
export function pack(s: owned<string>): Projection0 { return new Projection0(new CompilerServices(wrap(move(s)))); }`,
    );
    const { exports, types } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    const space = exports[0].type.slice(0, exports[0].type.lastIndexOf("."));
    for (const name of ["Text", "CompilerServices", "Projection0"]) {
        const type = types.find(t => t.name === name);
        assert.equal(type.type, space + "." + name);
        assert.equal(type.collided, false);
    }
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using ${space};
using Api = ${exports[0].type};
class Probe {
    static void Main() {
        Text text = Api.Wrap("one");
        Projection0 outer = Api.Pack("two");
        CompilerServices inner = outer.Value;
        if (Api.Unwrap(text) != "one" || inner.Text.Value != "two") throw new System.Exception();
    }
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("the generated handle does not declare a property or method with the name of its class", () => {
    const cwd = project({ targets: { csharp: { exports: { "src/main.ts": ["create", "read", "open", "begin"] } } } });
    build(
        cwd,
        `import { drop } from "lang:classes";
class Cell {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Cell>): void {}
}
export function create(n: int32): Cell { return new Cell(n); }
export function read(item: Cell): int32 { return item.n; }
class Receive { @drop end(this: mut<Receive>): void {} }
class Dispose { @drop end(this: mut<Dispose>): void {} }
export function open(): Receive { return new Receive(); }
export function begin(): Dispose { return new Dispose(); }`,
    );
    const { exports, types } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    assert.ok(types.some(t => t.name === "Cell") && types.some(t => t.name === "Receive"));
    assert.ok(types.some(t => t.name === "MainDispose"));
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using Api = ${exports[0].type};
class Probe {
    static void Main() {
        using var a = Api.Create(5);
        using var b = Api.Open();
        using var c = Api.Begin();
        if (Api.Read(a) != 5) throw new System.Exception();
    }
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a public keyword uses CLR names and keeps a second alias in a different module", () => {
    const cwd = project({ targets: { csharp: { exports: { "src/main.ts": ["get"], "src/other.ts": ["read"] } } } });
    writeFileSync(
        join(cwd, "src/other.ts"),
        `export type { event } from "./main";
export function read(): int32 { return 4; }`,
    );
    build(
        cwd,
        `export type event = { event: int32 };
export function get(): event { return { event: 7 }; }`,
    );
    const { exports, types } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    const [type] = types;
    assert.equal(type.name, "Event");
    assert.equal(type.type, "Unnamed.Event");
    assert.deepEqual(type.aliases, [{ instance: "project", module: "other.ts", name: "event" }]);
    assert.deepEqual(type.parts, ["EventValue: int"]);
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using Api = ${exports[0].type};
class Probe {
    static void Main() {
        Unnamed.Event item = Api.Get();
        if (item.EventValue != 7 ||
            item.GetType().FullName != "${type.type}") throw new System.Exception();
    }
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

function assembly(source) {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] }, { restore: false });
    const lib = join(cwd, "node_modules", "probe");
    mkdirSync(lib, { recursive: true });
    writeFileSync(
        join(lib, "Probe.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
<TargetFramework>net11.0</TargetFramework><PackageId>Probe.Calls</PackageId><Version>1.0.0</Version>
<Features>updated-memory-safety-rules</Features></PropertyGroup></Project>`,
    );
    writeFileSync(join(lib, "Api.cs"), source);
    const file = join(cwd, "Example.csproj");
    writeFileSync(
        file,
        readFileSync(file, "utf8").replace(
            "</ItemGroup>",
            '<PackageReference Include="Probe.Calls" Version="1.0.0" /></ItemGroup>',
        ),
    );
    const tools = { cwd, timeout: 60000, env: { ...process.env, NUGET_PACKAGES: join(cwd, "cache") } };
    execFileSync("dotnet", ["pack", join(lib, "Probe.csproj"), "-o", lib, "--source", lib], tools);
    execFileSync("dotnet", ["restore", file, "--source", lib], tools);
    return cwd;
}

test("in and params calls keep their exact CLR forms across scalar, list and hidden out inputs", () => {
    const cwd = assembly(`namespace Probe;
public static class Values {
    public static int Read(in int a) => a;
    public static void Next(out int result, in int a) => result = a + 1;
    public static int Sum(params int[] xs) {
        int sum = 0;
        foreach (var x in xs) sum += x;
        if (xs.Length > 0) xs[0] = 88;
        return sum;
    }
    public static int Choose(int n) => n;
    public static int Choose(params int[] xs) => -1;
    public static void Size(out int count, params int[] xs) => count = xs.Length;
}
public class Total {
    public int Value { get; }
    public Total(params int[] xs) { Value = Values.Sum(xs); }
}`);
    build(
        cwd,
        `import { Values, Total } from "Probe";
export function main(): void {
    if (Values.Read(7) !== 7 || Values.Next(8) !== 9) throw new Error("in");
    if (Values.Sum() !== 0 || Values.Sum(2,3) !== 5) throw new Error("pack");
    if (Values.Sum(1,2,3,4,5,6,7,8) !== 36) throw new Error("eight");
    const items: int32[] = [3,4,5];
    if (Values.Sum(items) !== 12 || items[0] !== 3) throw new Error("fresh");
    if (Values.Choose(5) !== 5) throw new Error("rank");
    if (Values.Size(5,6) !== 2) throw new Error("out pack");
    const total = new Total(3,8);
    if (total.Value() !== 11) throw new Error("constructor");
}`,
    );
    const generated = moduleSource(cwd);
    assert.match(generated, /@Next\(out int out0, in a0\)/);
    assert.match(generated, /@Sum\(new global::@System\.@Int32\[\] \{ a0, a1 \}\)/);
    assert.match(generated, /@Sum\(Arrays\.Export\(a0\)\)/);
    execFileSync(
        "dotnet",
        ["run", "--no-restore", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
});

test("Contains copies text and requires ownership of a class without Copy", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    build(
        cwd,
        `import { HashSet } from "System.Collections.Generic";
export function main(): void {
    const names = new HashSet<string>();
    const name = "blue";
    names.Add(name);
    if (!names.Contains(name) || name !== "blue") throw new Error("copy");
}`,
    );
    execFileSync(
        "dotnet",
        ["run", "--no-restore", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
    const refusal = build(
        cwd,
        `import { HashSet } from "System.Collections.Generic";
import { owned } from "lang:ownership";
import { FileStream } from "System.IO";
import { attr, native } from "lang:attributes";
attr(native({ binds: FileStream, category: "owner", release: "platform" }));
declare class Stream {}
function lookup(files: HashSet<Stream>, file: owned<Stream>): Stream {
    files.Contains(file);
    return move(file);
}
export function main(): void {}`,
        1,
    );
    assert.match(refusal, /main\.ts:8:20 BODY04 expected Copy found Stream/);
});

test("generic CLR inputs transfer values while handle disposal stays explicit", () => {
    const cwd = assembly(`#nullable enable
namespace Probe;
public sealed class Single<T> {
    private T item = default!;
    private bool occupied;
    public T Echo(T value) => value;
    public void Add(T value) {
        if (occupied) throw new System.InvalidOperationException("occupied");
        item = value;
        occupied = true;
    }
    public T Get() {
        if (!occupied) throw new System.InvalidOperationException("empty");
        T value = item;
        item = default!;
        occupied = false;
        return value;
    }
}
public sealed class Ticket : System.IDisposable {
    private static int ends;
    private bool ended;
    public static int Ends() => ends;
    public void Dispose() {
        if (ended) throw new System.InvalidOperationException("twice");
        ended = true;
        ++ends;
    }
}`);
    build(
        cwd,
        `import { Single, Ticket } from "Probe";
import { List } from "System.Collections.Generic";
export function main(): void {
    if (new Single<int32>().Echo(7) !== 7) throw new Error("number");
    if (new Single<string>().Echo("value") !== "value") throw new Error("string");
    const list = new List<int32>();
    list.Add(3);
    if (new Single<List<int32>>().Echo(list).Count() !== 1) throw new Error("list");
    const holder = new Single<Ticket>();
    holder.Echo(new Ticket()).Dispose();
    holder.Add(new Ticket());
    if (Ticket.Ends() !== 1) throw new Error("early end");
    holder.Get().Dispose();
    if (Ticket.Ends() !== 2) throw new Error("missing end");
}`,
    );
    execFileSync(
        "dotnet",
        ["run", "--no-restore", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
});

test("a CLR name and its generic arity stay distinct in declarations, parameters and results", () => {
    const cwd = assembly(`#nullable enable
namespace Probe;
public class Box {
    public static Box<int> Make() => new Box<int>(7);
    public static int Read(Box<int> value) => value.Value;
}
public class Box<T> {
    public T Value { get; }
    public Box(T value) { Value = value; }
}
public class Single<T> {
    public T Echo(T n) => n;
}
public class Pair<T> {}
public class Pair<T,U> { public int Echo(U n) => System.Convert.ToInt32(n); }
public class Name {}
public class Name<T> {}
public class Name_1 {}`);
    build(
        cwd,
        `import { Box, Box_1, Single, Pair_2 } from "Probe";
export function main(): void {
    const first = Box.Make();
    const second = new Box_1<int32>(9);
    if (Box.Read(first) !== 7 || Box.Read(second) !== 9) throw new Error("argument");
    if (second.Value() !== 9) throw new Error("receiver");
    const pair = new Pair_2<int32, int32>();
    if (pair.Echo(11) !== 11) throw new Error("two");
    if (new Single<int32>().Echo(5) !== 5) throw new Error("member");
}`,
    );
    execFileSync(
        "dotnet",
        ["run", "--no-restore", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
    const collision = build(
        cwd,
        `import { Name_1 } from "Probe";
export function main(): void { const n = new Name_1(); }`,
        1,
    );
    assert.match(collision, /Projected spelling collides for Probe.Name_1/);
});

function genericClient(signature) {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] }, { restore: false });
    writeFileSync(
        join(cwd, "src/Native.ts"),
        `import { Plain } from "lang:capabilities";
import { attr, native } from "lang:attributes";
import { Native as ProviderApi } from "./Native.cs";
attr(native({binds:ProviderApi.id,types:[{takes:"any"}], thread:"any", requires:"nothing", fails:false, reenters:false}),
    {value:native({escapes:"no"})});
export declare function id<T extends Plain>(value: T): T;`,
    );
    writeFileSync(join(cwd, "src/Native.cs"), `public static class Native { public static ${signature} => value; }`);
    execFileSync("dotnet", ["restore", "Example.csproj"], { cwd, timeout: 60000 });
    return cwd;
}

test("a bad closed ABI names the first use of that application", () => {
    const cwd = genericClient("int id<T>(int value)");
    const report = build(
        cwd,
        `import { id } from "./Native";
export function main(): void {
    const first = id<int32>(1);
    const second = id<uint32>(2);
    const third = id<uint32>(3);
}`,
        1,
    );
    assert.match(report, /main\.ts:4:.*CSHARP_LINK.*id.*expected/);
});

test("ordinary CLR references use the selected Release image and refuse missing or stale output", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] }, { restore: false });
    const lib = join(cwd, "node_modules", "lib");
    mkdirSync(lib, { recursive: true });
    const provider = join(lib, "Lib.csproj");
    writeFileSync(
        provider,
        `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
<TargetFrameworks>net10.0;net11.0</TargetFrameworks><AssemblyName>Support</AssemblyName>
<Features>updated-memory-safety-rules</Features></PropertyGroup></Project>`,
    );
    const source = join(lib, "Api.cs");
    writeFileSync(source, "namespace Lib; public static class Tools { public static int Next(int n) => n + 1; }");
    const file = join(cwd, "Example.csproj");
    writeFileSync(
        file,
        readFileSync(file, "utf8").replace(
            "</ItemGroup>",
            '<ProjectReference Include="node_modules/lib/Lib.csproj"/></ItemGroup>',
        ),
    );
    const options = { cwd, timeout: 60000 };
    execFileSync("dotnet", ["restore", file, "--source", lib], options);
    const client = `import { Tools } from "Lib";
export function main(): void { if (Tools.Next(4) !== 5) throw new Error("project reference"); }`;
    const refusal = () => {
        const message = build(cwd, client, 1);
        assert.match(message, /CSHARP_PROJECT.*Release.*net11\.0.*Support\.dll/s);
        assert.match(message, /dotnet build .*Lib\.csproj.*-c Release/);
    };
    refusal();
    execFileSync("dotnet", ["build", provider, "-c", "Release", "-f", "net11.0", "--no-restore"], options);
    build(cwd, client);
    const { references } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    const digest = createHash("sha256")
        .update(readFileSync(join(lib, "bin/Release/net11.0/Support.dll")))
        .digest("hex");
    assert.deepEqual(
        references.filter(row => row.origin.startsWith("project/")),
        [{ origin: "project/Support/1.0.0", role: "compile", identity: "Support,1.0.0.0,,", digest }],
    );
    execFileSync("dotnet", ["run", "--no-restore", "--project", file, "-c", "Release", ...sdkTargets(cwd)], options);
    writeFileSync(source, "namespace Lib; public static class Tools {}");
    refusal();
});

test("stale restore data cannot supply a changed, removed or newly required package", () => {
    const cwd = assembly("namespace Probe; public static class Tools { public static int Read() => 2; }");
    const file = join(cwd, "Example.csproj");
    const original = readFileSync(file, "utf8");
    const client = `import { Tools } from "Probe";
export function main(): void { if (Tools.Read() !== 2) throw new Error("read"); }`;
    for (const change of [
        original.replace('Version="1.0.0"', 'Version="2.0.0"'),
        original.replace(/<PackageReference [^>]+\/>/, ""),
        original.replace("</ItemGroup>", '<PackageReference Include="Missing" Version="1.0.0"/></ItemGroup>'),
    ]) {
        writeFileSync(file, change);
        const report = build(cwd, client, 1);
        assert.match(report, /CSHARP_PROJECT.*obj\/project\.assets\.json.*dotnet restore .*Example\.csproj/s);
    }
    for (const version of ["1.0", "1.0.0+source", "1.00.0"]) {
        writeFileSync(file, original.replace('Version="1.0.0"', `Version="${version}"`));
        build(cwd, client);
    }
    const { references, runtimeId } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    assert.equal(runtimeId, "");
    const origin = "package/Probe.Calls/1.0.0";
    const digest = createHash("sha256")
        .update(readFileSync(join(cwd, "cache/probe.calls/1.0.0/lib/net11.0/Probe.dll")))
        .digest("hex");
    assert.deepEqual(
        references.filter(row => row.origin === origin),
        ["compile", "runtime"].map(role => ({ origin, role, identity: "Probe,1.0.0.0,,", digest })),
    );
    assert.ok(
        references.some(
            row => row.origin === "pack/Microsoft.NETCore.App.Ref/11.0.0" && row.identity.startsWith("System.Runtime,"),
        ),
    );
    const rows = references.map(row => JSON.stringify(row));
    assert.deepEqual(rows, rows.toSorted());
    assert.ok(rows.every(row => !row.includes(cwd)));
});

test("a native generic constraint must hold for the exact application at each use", () => {
    const two = `import { id } from "./Native";
export function main(): void {
    const first = id<int32>(1);
    const second = id<uint32>(2);
}`;
    for (const [constraint, failure] of [
        ["struct", null],
        ["class", /CS0452.*int.*Native\.id/],
        ["System.IComparable<int>", /CS0315.*uint.*Native\.id/],
    ]) {
        const cwd = genericClient("T id<T>(T value) where T : " + constraint);
        build(cwd, two);
        const result = spawnSync("dotnet", ["build", "--no-restore", "-c", "Release", ...sdkTargets(cwd)], {
            cwd,
            timeout: 60000,
            encoding: "utf8",
        });
        assert.ifError(result.error);
        const output = result.stdout + result.stderr;
        assert.equal(result.status, failure === null ? 0 : 1, output);
        if (failure !== null) {
            assert.match(output, failure);
        }
    }
});

test("the first SDK inspection excludes explicit generated sources before path resolution", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    const file = join(cwd, "Example.csproj");
    writeFileSync(
        file,
        readFileSync(file, "utf8").replace(
            "</ItemGroup>",
            '<Compile Remove="out/csharp/generated/Start.cs"/><Compile Include="out/csharp/generated/Start.cs"/></ItemGroup>',
        ),
    );
    writeFileSync(join(cwd, "src/main.cs"), "public static class main { public static int next() => 3; }");
    const client = `import { attr, native } from "lang:attributes";
import { main as ProviderApi } from "./main.cs";
attr(native({binds:ProviderApi.next,thread:"any",requires:"nothing",fails:false,reenters:false}));
declare function next(): int32;
export function main(): void { if(next() !== 3) throw new Error('next'); }`;
    build(cwd, client);
    build(cwd, client);
    execFileSync("dotnet", ["run", "--project", file, "-c", "Release", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("source libraries check the framework and require restore only for assembly imports", () => {
    const cwd = project({ targets: ["csharp"] }, { restore: false });
    writeFileSync(join(cwd, "src/area.ts"), "export function area(): int32 { return 1; }");
    const file = join(cwd, "Example.csproj");
    const projectFile = readFileSync(file, "utf8");
    const check = () =>
        spawnSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "check"], {
            cwd,
            encoding: "utf8",
            timeout: 60000,
        });
    writeFileSync(file, projectFile.replace("net11.0", "net8.0"));
    const bad = check();
    assert.equal(bad.status, 1);
    assert.match(bad.stdout + bad.stderr, new RegExp("CSHARP_VERSION.*net8.0.*" + process.arch));
    writeFileSync(file, projectFile);
    const plain = check();
    assert.equal(plain.status, 0, plain.stdout + plain.stderr);
    assert.ok(!existsSync(join(cwd, "obj/project.assets.json")));
    writeFileSync(
        join(cwd, "src/area.ts"),
        'import { Environment } from "System"; export function area(): int32 { return Environment.CurrentManagedThreadId(); }',
    );
    const missing = check();
    assert.equal(missing.status, 1, missing.stdout + missing.stderr);
    assert.match(missing.stdout + missing.stderr, /CSHARP_PROJECT.*project\.assets\.json.*dotnet restore/);
    assert.ok(!existsSync(join(cwd, "obj/project.assets.json")));
    assert.ok(!existsSync(join(cwd, "out/csharp")));
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], { cwd, timeout: 60000 });
    const good = check();
    assert.equal(good.status, 0, good.stdout + good.stderr);
    assert.ok(!existsSync(join(cwd, "out/csharp")));
});

test("a tokenless CLR Object result resolves across namespaces without an explicit Object import", () => {
    const cwd = project({ name: "socket-options:", targets: ["csharp"] });
    writeFileSync(
        join(cwd, "src/options.ts"),
        `import { Socket, SocketOptionLevel, SocketOptionName } from "System.Net.Sockets";
import { Convert, Environment } from "System";

export function environmentCount(): int32 {
    const table = Environment.GetEnvironmentVariables();
    return table.Count();
}

export function socketError(socket: Socket): int32 {
    const value = socket.GetSocketOption(SocketOptionLevel.Socket, SocketOptionName.Error);
    return Convert.ToInt32(value);
}
`,
    );
    const options = { cwd, timeout: 60000, encoding: "utf8" };
    const result = spawnSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "check"], options);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("a missing SDK project gives the same setup with and without a CLR import", () => {
    const cwd = temporaryDirectory("missing project ");
    installExecutor(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    for (const prefix of ["", 'import { File } from "System.IO";']) {
        const report = build(cwd, prefix + "export function main(): void {}", 1);
        assert.match(report, /CSHARP_PROJECT.*dotnet new console.*runtime-async=on.*dotnet restore/s);
        assert.match(report, /project reference only for a provider with its own \.NET project/);
    }
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({ name: "geometry", targets: { csharp: { exports: { "src/main.ts": ["area"] } } } }),
    );
    for (const prefix of ["", 'import { File } from "System.IO";']) {
        const report = build(cwd, prefix + "export function area(): int32 { return 1; }", 1);
        assert.match(report, /CSHARP_PROJECT.*dotnet new classlib.*Class1\.cs/s);
        assert.match(report, /project reference only for a provider with its own \.NET project/);
    }
});

test("the SDK alphabet distinguishes café from caf_ and keeps Unicode member names", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    for (const [name, value] of [
        ["café", 1],
        ["caf_", 2],
        ["1café", 3],
        ["class", 4],
    ]) {
        const owner = name === "class" ? "@class" : name === "1café" ? "_1café" : name;
        writeFileSync(
            join(cwd, "src", name + ".ts"),
            `import { attr, native } from "lang:attributes";
import { ${owner.replace(/^@/, "")} as ProviderApi } from "./${name}.cs";
attr(native({binds:ProviderApi.幅,thread:"any",requires:"nothing",fails:false,reenters:false}));
export declare function 幅(): int32;`,
        );
        writeFileSync(
            join(cwd, "src", name + ".cs"),
            `public static class ${owner} { public static int 幅() => ${value}; }`,
        );
    }
    build(
        cwd,
        `import { 幅 as a } from "./café";
import { 幅 as b } from "./caf_";
import { 幅 as c } from "./1café";
import { 幅 as d } from "./class";
export function main(): void { if(a()+b()+c()+d() !== 10) throw new Error("names"); }`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("an evaluated SDK input inside marked output prevents its replacement", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    const client = "export function main(): void {}";
    build(cwd, client);
    const app = join(cwd, "Example.csproj");
    const props = join(cwd, "out/csharp/local.props");
    const setting = "<Features>$(Features);runtime-async=on</Features>";
    writeFileSync(
        app,
        readFileSync(app, "utf8")
            .replace(setting, "")
            .replace("</Project>", '<Import Project="out/csharp/local.props"/></Project>'),
    );
    const source = "<Project><PropertyGroup>" + setting + "</PropertyGroup></Project>";
    writeFileSync(props, source);
    const newest = new Date(Date.now() + 3000);
    utimesSync(props, newest, newest);
    for (const action of ["check", "build"]) {
        const result = spawnSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), action], {
            cwd,
            encoding: "utf8",
            timeout: 60000,
        });
        assert.equal(result.status, 1, result.stdout + result.stderr);
        assert.match(result.stdout + result.stderr, /FILE04.*local\.props/s);
        assert.equal(readFileSync(props, "utf8"), source);
    }
});

test("an unresolved CLR type names the library requesting it in the application graph", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] }, { restore: false });
    const lib = join(cwd, "node_modules/provider");
    mkdirSync(join(lib, "src"), { recursive: true });
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ dependencies: { provider: "1.0.0" } }));
    writeFileSync(join(lib, "package.json"), JSON.stringify({ name: "provider", version: "1.0.0" }));
    writeFileSync(join(lib, "tsonic.json"), JSON.stringify({ name: "sample:", targets: ["csharp"] }));
    writeFileSync(
        join(lib, "src/probe.ts"),
        `import { Tools } from "Absent";
export function read(): int32 { return Tools.Read(); }`,
    );
    execFileSync("dotnet", ["restore", "Example.csproj", "--source", lib], { cwd, timeout: 60000 });
    const message = build(
        cwd,
        `import { read } from "sample:probe";
export function main(): void { const n = read(); }`,
        1,
    );
    assert.match(message, /LINK07.*provider.*Missing namespace Absent/);
});

test("styled public collisions name both declarations and style off keeps both usable", () => {
    const exports = { "src/main.ts": ["itemID", "item_id"] };
    const cwd = project({ targets: { csharp: { exports } } });
    const source = `export function itemID(): int32 { return 10; }
export function item_id(): int32 { return 20; }`;
    const report = build(cwd, source, 1);
    assert.match(report, /CSHARP_EXPORT/);
    assert.match(report, /itemID/);
    assert.match(report, /item_id/);
    assert.match(report, /ItemId/);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ targets: { csharp: { exports, styleNames: false } } }));
    build(cwd, source);
    const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    assert.deepEqual(manifest.exports.map(row => row.method).sort(), ["itemID", "item_id"]);
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using Api = ${manifest.exports[0].type};
class Probe {
    static int Main() => Api.itemID() == 10 && Api.item_id() == 20 ? 0 : 1;
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("file hosts keep a sibling directory, authored product and existing Functions host distinct", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    const src = join(cwd, "src/catalog");
    mkdirSync(join(src, "report"), { recursive: true });
    writeFileSync(
        join(src, "report.ts"),
        `export class Report {
    total: int32;
    constructor(n: int32) { this.total = n; }
}
export function make(): Report { return new Report(1); }`,
    );
    writeFileSync(join(src, "report-functions.ts"), "export function another(): int32 { return 2; }");
    writeFileSync(join(src, "report/extra.ts"), "export function extra(): int32 { return 3; }");
    writeFileSync(join(src, "estimate.ts"), "export function estimate(): int32 { return 4; }");
    writeFileSync(join(src, "rate.ts"), "export const rate: int32 = 5;");
    build(
        cwd,
        `import { make } from "./catalog/report";
import { another } from "./catalog/report-functions";
import { extra } from "./catalog/report/extra";
import { estimate } from "./catalog/estimate";
import { rate } from "./catalog/rate";
export function main(): void {
    if (make().total + another() + extra() + estimate() + rate !== 15) throw new Error("names");
}`,
    );
    const base = join(cwd, "out/csharp/generated/project/Catalog");
    const read = name => readFileSync(join(base, name + ".cs"), "utf8");
    assert.match(read("Report"), /struct Report\b/);
    assert.match(read("Report"), /static class CatalogReportFunctions\b/);
    assert.match(read("ReportFunctions"), /static class ReportFunctions\b/);
    assert.match(read("Report/Extra"), /namespace Catalog\.ReportNamespace;/);
    assert.match(read("Estimate"), /int EstimateFunc\(\)/);
    assert.match(read("Rate"), /int RateValue\b/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("authored Work Text and Cell coexist with runtime storage, strings and closures", () => {
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    build(
        cwd,
        `class Text {
    message: string;
    constructor(message: string) { this.message = message; }
}
class Cell {
    number: int32;
    constructor(number: int32) { this.number = number; }
}
class Work {
    value: Cell;
    constructor(n: int32) { this.value = new Cell(n); }
}
function call(f: (n: int32) => int32): int32 { return f(4); }
export function main(): void {
    const amount: int32 = 3;
    const work = new Work(call((n: int32): int32 => n + amount));
    const text = new Text("value");
    if (text.message !== "value" || work.value.number !== 7) throw new Error("collision");
}`,
    );
    const out = join(cwd, "out/csharp");
    const code = readFileSync(join(out, "generated/project/Main.cs"), "utf8");
    for (const type of ["Work", "Text", "Cell"]) {
        assert.match(code, new RegExp("struct " + type + "\\b"));
    }
    assert.doesNotMatch(code, /global::Tsonic\.Runtime\.Text\b/);
    const { files } = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
    assert.ok(files.some(name => name.endsWith("/Pending.cs")));
    assert.ok(files.some(name => name.endsWith("/Loan.cs")));
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});
