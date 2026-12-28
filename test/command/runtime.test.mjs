import { application, moduleSource } from "../support/project.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";

const local = { thread: "program", requires: "nothing", reenters: false, fails: true };
const wait = { ...local, failslater: true, failsclose: true };
const stop = { ...local, thread: "any", ends: false };
const callback = { keeps: true, calls: ["later"], accepts: "native" };
const text = { escapes: "no" };
const rules = {
    schedule: { ...wait, runtime: "timer.start", inputs: [{}, {}] },
    frames: { ...local, runtime: "diagnostics.stack", inputs: [] },
    current: { ...local, runtime: "loop.slot", callsThroughResult: "none", types: [{ takes: "any" }],
        reenters: true, inputs: [{ keeps: false, calls: ["during"], accepts: "passes" }] },
    pause: { ...wait, runtime: "task.suspend", reenters: true, inputs: [
        { keeps: false, calls: ["during"], accepts: "native" }, callback] },
    enqueue: { ...local, runtime: "task.microtask", inputs: [callback] },
    fail: { ...stop, runtime: "failure.host", inputs: [text, text, text, text] },
    damaged: { ...stop, runtime: "failure.damaged", fails: false, inputs: [text] }
};

const declarations = `export declare function schedule(delay: uint32, referenced: boolean): Task<void>;
export declare function frames(): string;
export declare function current<T>(create: owned<() => T>): Shared<T>;
export declare function pause(register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>,
    detach: owned<() => void>): Task<void>;
export declare function enqueue(callback: owned<() => void>): void;
export declare function fail(kind: uint32 | null, code: int32 | string | null, message: string, place: string): never;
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
    await schedule(1, true);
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
    writeFileSync(join(cwd, "src/roles.rules.json"), JSON.stringify(rules));
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    execFileSync(process.execPath, [entry, "build"], {cwd, timeout: 60000});
    assert.match(moduleSource(cwd), /Fault\.Host\(/);
    assert.equal(existsSync(join(cwd, "out/csharp/generated/ForeignCalls.cs")), false);
    assert.equal(existsSync(join(cwd, "out/csharp/Tsonic.targets")), false);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
});
