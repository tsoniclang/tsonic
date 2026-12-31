import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import test from "node:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { application, markedSource, moduleSource, sdkTargets } from "../support/project.mjs";

const source = `import { pooled, spawn, scope, slot, executor } from "common:threads";
import { Atomic } from "common:atomic";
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
function workerSlot(initial: uint32): uint32 {
    const local = slot<uint32>(executor, (): uint32 => initial);
    return local.value;
}
export async function main(): Task<void> {
    preparation();
    const count = new Atomic<uint32>(0);
    const local = slot<uint32>(executor, (): uint32 => 7);
    scope(group => {
        group.spawn((): void => { count.fetchAdd(1); });
        group.spawn((): void => {
            const other = slot<uint32>(executor, (): uint32 => 1);
            count.fetchAdd(other.value);
        });
        group.spawn((): void => { count.fetchAdd(workerSlot(2)); });
        group.spawn((): void => {
            if (workerSlot(3) !== 3) throw new Error("outer slot");
            scope(inner => {
                inner.spawn((): void => {
                    if (workerSlot(4) !== 4) throw new Error("nested slot");
                });
            });
            if (workerSlot(5) !== 3) throw new Error("outer slot after join");
        });
    });
    if (count.load() !== 4 || local.value !== 7 || workerSlot(6) !== 7) throw new Error("scoped workers");
    const worker = spawn<int32>(() => 21);
    const answer = move(worker).join();
    if (await pooled<int32>(() => answer * 2) !== 42) throw new Error("answer");
    const n = await seed();
    const shape: Shape & Send = new Square();
    if (await pooled<int32>(() => inspect(move(shape))) !== n * n) throw new Error("interface");
    const job: (() => void) & Send = nothing;
    const done = spawn(move(job));
    move(done).join();
    await pooled(() => {});
    const bad = spawn<int32>(fail);
    let errors: int32 = 0;
    try { move(bad).join(); } catch (e) { if (e.message === "worker failure") errors += 1; }
    try { await pooled<int32>(fail); } catch (e) { if (e.message === "worker failure") errors += 1; }
    if (errors !== 2 || new Local().read() !== 21) throw new Error("worker outcome");
}`;

test("consuming calls and both worker roles transfer one outcome", () => {
    const cwd = temporaryDirectory("worker ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), source);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = moduleSource(cwd);
    // Threads and the pool come from the platform package (common:threads).
    assert.match(code, /@Threads\.@start\(/);
    assert.match(code, /@Threads\.@submit\(/);
    assert.match(code, /internal static Job<int, [^\n]+> seed\(\)\s*\{[^}]*Task\.FromResult\(/);
    execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Example.csproj", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
        stdio: "inherit",
    });
});

test("a worker without a selected driver start keeps the user's throw site", () => {
    const cwd = temporaryDirectory("worker source ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { spawn } from "common:threads";
function failWorker(): int32 {
    throw new Error("worker line");
}
export function main(): void {
    const job = spawn<int32>(failWorker);
    try { move(job).join(); } catch (error) {
        if (error.message === "worker line") return;
        throw move(error);
    }
    throw new Error("missing failure");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = markedSource(cwd);
    assert.doesNotMatch(code, /#line .*<generated driver>/);
    assert.match(code, /\bplain\([^\n]*\)\s*\{\s*#line hidden/);
    assert.match(code, /\bfailWorker\([^\n]*\)\s*\{\s*#line 3 "[^"]*src\/main\.ts"/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("the async entry without a worker hides the generated start", () => {
    const cwd = temporaryDirectory("entry source ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/main.ts"),
        `async function step(): Task<int32> { return 2; }
export async function main(): Task<void> {
    if (await step() !== 2) throw new Error("wrong result");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = markedSource(cwd);
    assert.doesNotMatch(code, /#line .*<generated driver>/);
    assert.match(code, /\bstart\(\)\s*\{\s*#line hidden/);
    assert.match(code, /#line \d+ "[^"]*src\/main\.ts"/);
});
