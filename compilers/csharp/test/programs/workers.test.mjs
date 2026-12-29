import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { processApplication } from "../support/process-slot.mjs";
import { moduleSource, sdkTargets } from "../support/project.mjs";

// Same roles as common:threads. Keep the writer test independent of package staging.
function workers() {
    const cwd = processApplication();
    writeFileSync(
        join(cwd, "src/worker.ts"),
        `import { once } from "lang:ownership";
import { Send } from "lang:capabilities";
import { Unsafe } from "lang:unsafe";
import { attr, native } from "lang:attributes";
attr(native({runtime:"thread.handle", category:"owner", release:"platform", types:[{takes:"any"}]}), {
    join: native({runtime:"thread.join", thread:"any", requires:"nothing", fails:true, reenters:false})
});
export declare class Thread<T extends Send> implements Unsafe<Send> {
    join(this: owned<Thread<T>>): T;
}
attr(native({runtime:"thread.spawn", thread:"any", requires:"nothing", fails:true, reenters:false, types:[{takes:"any"}]}),
    {job: native({keeps:true, calls:["during","later","foreign"], accepts:"native"})});
export declare function spawn<T extends Send>(job: owned<once<() => T> & Send>): Thread<T>;`,
    );
    return cwd;
}

const source = `import { spawn } from "./worker";
import { pooled } from "./lib";
import { once } from "lang:ownership";
import { ThreadBound, Send } from "lang:capabilities";

class Local implements ThreadBound { read(): int32 { return 21; } }
interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 4; } }
class Ticket {
    readonly value: int32;
    constructor(value: int32) { this.value = value; }
    count(): int32 { return this.value; }
}

function fail(): int32 { throw new Error("worker failure"); }
function discard(job: owned<once<() => Ticket>>): void {}
function invoke(job: owned<once<(n: int32) => int32>>): int32 { return job(fail()); }
function preparation(): void {
    let initial = new Ticket(1);
    discard(() => move(initial));
    let retained = new Ticket(2);
    try { invoke((n: int32) => retained.count() + n); }
    catch (e) { if (e.message !== "worker failure") throw move(e); }
    let ticket = new Ticket(3);
    const worker = spawn<Ticket>(() => move(ticket));
    const result = move(worker).join();
    if (result.value !== 3) throw new Error("moved capture");
}
async function seed(): Task<int32> { return 2; }
function inspect(shape: owned<Shape & Send>): int32 { return shape.area(); }
function nothing(): void {}
export async function main(): Task<void> {
    preparation();
    const worker = spawn<int32>(() => 21);
    const answer = move(worker).join();
    if (await pooled<int32>(() => answer * 2) !== 42) throw new Error("answer");
    const n = await seed();
    const shape: Shape & Send = new Square();
    if (await pooled<int32>(() => inspect(move(shape))) !== n * n) throw new Error("interface");
    const job: (() => void) & Send = nothing;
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
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = moduleSource(cwd);
    assert.match(code, /Dedicated<int, .*?>\.Start\(/);
    assert.match(code, /\.Queue\);/);
    assert.match(code, /int seed\(\)/);
    assert.doesNotMatch(code, /Job<int, [^\n]+> seed\(/);
    execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Example.csproj", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
        stdio: "inherit",
    });
});
