import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { processApplication } from "../support/process-slot.mjs";
import { moduleSource } from "../support/project.mjs";

// Same roles as common:threads. Keep the writer test independent of package staging.
function workers() {
    const cwd = processApplication();
    writeFileSync(join(cwd, "src/worker.ts"), `import { once } from "lang:ownership";
import { Sendable } from "lang:capabilities";
import { Unsafe } from "lang:unsafe";
import { attr, native } from "lang:attributes";
attr(native({runtime:"thread.handle", category:"owner", release:"platform", types:[{takes:"any"}]}), {
    join: native({runtime:"thread.join", thread:"any", requires:"nothing", fails:true, reenters:false})
});
export declare class Thread<T extends Sendable> implements Unsafe<Sendable> {
    join(this: owned<Thread<T>>): T;
}
attr(native({runtime:"thread.spawn", thread:"any", requires:"nothing", fails:true, reenters:false, types:[{takes:"any"}]}),
    {job: native({keeps:true, calls:["during","later","foreign"], accepts:"native"})});
export declare function spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>;`);
    return cwd;
}

const source = `import { spawn } from "./worker";
import { pooled } from "./lib";
import { drop } from "lang:classes";
import { Shared } from "lang:sharing";
import { Atomic } from "lang:threads";
import { once } from "lang:ownership";
import { ThreadBound, Sendable } from "lang:capabilities";

class Local implements ThreadBound { read(): int32 { return 21; } }
interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 4; } }
class Ticket {
    readonly ends: Shared<Atomic<int32>>;
    constructor(counter: owned<Shared<Atomic<int32>>>) { this.ends = move(counter); }
    count(): int32 { return this.ends.value.load(); }
    @drop
    end(this: mut<Ticket>): void {
        this.ends.value.store(this.ends.value.load() + 1);
    }
}

function fail(): int32 { throw new Error("worker failure"); }
function discard(job: owned<once<() => Ticket>>): void {}
function invoke(job: owned<once<(n: int32) => int32>>): int32 { return job(fail()); }
function preparation(): void {
    const counter = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    let initial = new Ticket(copy(counter));
    discard(() => move(initial));
    if (counter.value.load() !== 1) throw new Error("unstarted");
    let retained = new Ticket(copy(counter));
    try { invoke((n: int32) => retained.count() + n); }
    catch (e) { if (e.message !== "worker failure") throw move(e); }
    if (counter.value.load() !== 2) throw new Error("prepare");
    {
        let ticket = new Ticket(copy(counter));
        const worker = spawn<Ticket>(() => move(ticket));
        const result = move(worker).join();
        if (result.ends.value.load() !== 2) throw new Error("moved capture");
    }
    if (counter.value.load() !== 3) throw new Error("result");
}
async function seed(): Task<int32> { return 2; }
function inspect(shape: owned<Shape & Sendable>): int32 { return shape.area(); }
function nothing(): void {}
export async function main(): Task<void> {
    preparation();
    const worker = spawn<int32>(() => 21);
    const answer = move(worker).join();
    if (await pooled<int32>(() => answer * 2) !== 42) throw new Error("answer");
    const n = await seed();
    const shape: Shape & Sendable = new Square();
    if (await pooled<int32>(() => inspect(move(shape))) !== n * n) throw new Error("interface");
    const job: (() => void) & Sendable = nothing;
    const done = spawn<void>(move(job));
    move(done).join();
    await pooled<void>(() => {});
    const bad = spawn<int32>(fail);
    let errors: int32 = 0;
    try { move(bad).join(); } catch (e) { if (e.message === "worker failure") errors += 1; }
    try { await pooled<int32>(fail); } catch (e) { if (e.message === "worker failure") errors += 1; }
    if (errors !== 2 || new Local().read() !== 21) throw new Error("worker outcome");
}`;

test("consuming calls and both worker roles transfer one outcome", () => {
    const cwd = workers();
    writeFileSync(join(cwd, "src/main.ts"), source);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], {cwd, timeout: 60000});
    const code = moduleSource(cwd);
    assert.match(code, /Dedicated<int, .*?>\.Start\(/);
    assert.match(code, /\.Queue\);/);
    assert.match(code, /int seed\(\)/);
    assert.doesNotMatch(code, /Job<int, [^\n]+> seed\(/);
    execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Example.csproj"],
        {cwd, timeout: 60000, stdio: "inherit"});
});

test("atomic updates preserve narrow storage, evaluation order and the previous value", () => {
    const cwd = workers();
    writeFileSync(join(cwd, "src/main.ts"), `import { Atomic } from "lang:threads";
import { Shared } from "lang:sharing";
import { spawn } from "./worker";
const Acquire: uint8 = 1;
const Release: uint8 = 2;
function next(log: Atomic<int32>, expected: int32): int32 {
    if (log.fetchAdd(1, 0) !== expected) throw new Error("argument order");
    return expected;
}
function fail(): int32 { throw new Error("desired"); }
function add(counter: Shared<Atomic<uint32>>): void {
    for (let i: int32 = 0; i < 1024; i += 1) counter.value.fetchAdd(1, 0);
}
export function main(): void {
    const signed = new Atomic<int8>(127);
    if (signed.fetchAdd(1) !== 127 || signed.compareExchange(-128, 3, 3, 1) !== -128 || signed.load() !== 3) throw new Error("narrow");
    const small = new Atomic<uint16>(65535);
    if (small.fetchAdd(1) !== 65535 || small.exchange(1) !== 0) throw new Error("unsigned");
    const large = new Atomic<uint64>(18446744073709551615);
    if (large.fetchAdd(1) !== 18446744073709551615 || large.load(Acquire) !== 0) throw new Error("wide");
    const log = new Atomic<int32>(0);
    const cell = new Atomic<int32>(7);
    if (cell.compareExchange(next(log, 0), next(log, 1), Release, 0) !== 7 || log.load() !== 2) throw new Error("mismatch");
    try { cell.exchange(fail()); } catch (e) { if (cell.load() !== 7) throw new Error("failed preparation"); }
    const counter = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const other = copy(counter);
    const worker = spawn<void>(() => add(other));
    add(counter);
    move(worker).join();
    if (counter.value.load() !== 2048) throw new Error("lost increment");
}`);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], {cwd, timeout: 60000});
    assert.match(moduleSource(cwd), /Interlocked\.Add\(/);
    execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Example.csproj"],
        {cwd, timeout: 60000, stdio: "inherit"});
});

test("user source supplies a bounded job and a generic wait by SDK identity", () => {
    const cwd = processApplication();
    writeFileSync(join(cwd, "src/Other.cs"), `#nullable enable
using System;
using Tsonic.Native;
namespace Outside;

public static class Router {
    public static void visit(ScopeBody<Batch> callback) {
        using var batch = new Batch();
        callback.Invoke(batch);
    }
    public static Bell<T> open<T>(Tsonic.Native.Mutex<T> source) => new(source.Condition());
}

public sealed class Batch : Owner {
    private Action? join;
    internal Batch() { }
    public void submit(BoundedJob work) {
        if (join != null) throw new InvalidOperationException();
        join = work.Start();
    }
    public override void Dispose() {
        var run = join;
        join = null;
        run?.Invoke();
    }
}

public sealed class Bell<T> : Owner {
    private readonly WaitSet set;
    internal Bell(WaitSet set) => this.set = set;
    public void pause(Guard<T> value) => value.Wait(set);
    public void notify() => set.SignalAll();
    public override void Dispose() { }
}`);
    writeFileSync(join(cwd, "src/provider.ts"), `import { Router as Host, Batch as NativeBatch, Bell as NativeBell } from "./Other.cs";
import { attr, native } from "lang:attributes";
import { Guard, Mutex } from "lang:threads";
import { Sendable, Shareable } from "lang:capabilities";
import { mut, owned } from "lang:ownership";
import { Unsafe } from "lang:unsafe";

attr(native({ binds: NativeBatch, category: "owner", release: "platform" }), {
    submit: [native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { work: native({ region: "receiver" }) }]
});
export declare class Batch {
    submit(work: owned<() => void>): void;
}

attr(native({ binds: Host.visit, thread: "any", requires: "nothing" }),
    { callback: native({ region: "fresh" }) });
export declare function visit(callback: (owner: Batch) => void): void;

attr(native({ binds: NativeBell, category: "owner", release: "platform", types: [{ takes: "any" }] }), {
    pause: [native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
        { value: native({ guard: "exclusive", escapes: "no" }) }],
    notify: native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } })
});
export declare class Bell<T> implements Unsafe<Sendable>, Unsafe<Shareable> {
    pause(value: mut<Guard<T>>): void;
    notify(): void;
}

attr(native({ binds: Host.open, thread: "any", requires: "nothing", types: [{ takes: "any" }] }),
    { source: native({ escapes: "no" }) });
export declare function open<T>(source: Mutex<T>): Bell<T>;`);
    writeFileSync(join(cwd, "src/main.ts"), `import { Batch, open, visit } from "./provider";
import { once, owned } from "lang:ownership";
import { Mutex } from "lang:threads";
function named(): void {}
function invokeOnce(action: owned<once<() => void>>): void { action(); }
function throughCapture(batch: Batch, job: owned<() => void>): void {
    invokeOnce(() => { batch.submit(move(job)); });
}
function forward(batch: Batch, job: owned<() => void>, other: owned<() => void>): void {
    other();
    batch.submit(move(job));
}
class State {
    ready: boolean;
    constructor() { this.ready = false; }
}
export function main(): void {
    const m = new Mutex<State>(new State());
    const bell = open<State>(m);
    visit(batch => {
        forward(batch, () => {
            using guard = m.lock();
            guard.value.ready = true;
            bell.notify();
        }, named);
        using guard = m.lock();
        while (!guard.value.ready) bell.pause(guard);
    });
    visit(batch => { forward(batch, named, named); });
    let failed = false;
    try { visit(batch => { throughCapture(batch, () => { throw new Error("job"); }); }); }
    catch { failed = true; }
    if (!failed) throw new Error("join did not report failure");
    const other = new Mutex<State>(new State());
    using wrong = other.lock();
    try { bell.pause(wrong); }
    catch {
        wrong.value.ready = true;
        return;
    }
    throw new Error("unrelated guard");
}`);
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-parallel", "--disable-build-servers"],
        {cwd, timeout: 60000});
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], {cwd, timeout: 60000});
    const code = moduleSource(cwd);
    assert.match(code, /Outside\.Router\.visit\(/);
    assert.match(code, /\.StartScoped\(/);
    execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Example.csproj"],
        {cwd, timeout: 60000, stdio: "inherit"});
});
