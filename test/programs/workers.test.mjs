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
export declare class Thread<T extends Sendable> implements Unsafe<Sendable> {
    join(this: owned<Thread<T>>): T;
}
export declare function spawn<T extends Sendable>(job: owned<once<() => T> & Sendable>): Thread<T>;`);
    const call = {thread: "any", requires: "nothing", fails: true, reenters: false};
    writeFileSync(join(cwd, "src/worker.rules.json"), JSON.stringify({
        Thread: {runtime: "thread.handle", category: "owner", release: "platform",
            types: [{takes: "any"}]},
        spawn: {...call, runtime: "thread.spawn", types: [{takes: "any"}],
            inputs: [{keeps: true, calls: ["during","later","foreign"], accepts: "native"}]},
        "Thread.join": {...call, runtime: "thread.join", receiver: {}, inputs: []}
    }));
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
function nothing(): void {}
export async function main(): Task<void> {
    preparation();
    const worker = spawn<int32>(() => 21);
    const answer = move(worker).join();
    if (await pooled<int32>(() => answer * 2) !== 42) throw new Error("answer");
    const n = await seed();
    const shape: Shape & Sendable = new Square();
    if (await pooled<int32>(() => shape.area()) !== n * n) throw new Error("interface");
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
