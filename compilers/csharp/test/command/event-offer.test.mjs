import { application, moduleSource } from "../support/project.mjs";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const program = `
import { eventOwner } from "common:events/program";
import { start as delay } from "common:executor/timer";
import { uncaught } from "common:executor/loop";
import { suspend, background } from "common:tasks/subscription";
import { Environment } from "System";
import { File } from "System.IO";
import { Rc } from "common:rc";
import { Cell } from "common:cell";

function trace(text: string): void { File.AppendAllText("trace", text + "/"); }
function mode(): string { return Environment.GetEnvironmentVariable("OFFER_MODE") ?? ""; }

function notify(kind: string, message: string): void {
    trace(kind);
    trace(message);
    File.WriteAllText("handler", \`\${Environment.CurrentManagedThreadId()}\`);
    if (mode() === "throw") { throw new Error("replacement"); }
}
function ordinary(message: string, name: string, code: string | null, detail: string | null): void {
    notify("ordinary", message);
}
function task(message: string, name: string, code: string | null, detail: string | null): void {
    notify("task", message);
}
async function failed(): Task<void> { throw new Error("original"); }
async function sibling(): Task<void> {
    await delay(1, true);
    trace("saved");
}
async function short(): Task<void> {
    await delay(1, false);
    trace("short");
}
async function watch(pending: owned<Task<void>>): Task<void> {
    await move(pending);
    trace("resumed");
}
function question(): boolean {
    trace("question");
    if (mode() === "live") { uncaught(new Error("original")); }
    return false;
}
function detach(): void { trace("detach"); }
function never(resume: owned<(error: owned<Error | null>) => void>): void {}
function immediate(resume: owned<(error: owned<Error | null>) => void>): void {
    resume(null);
    resume(new Error("duplicate"));
    trace("registered");
}
function staged(resume: owned<(error: owned<Error | null>) => void>): void {
    resume(null);
    throw new Error("registration");
}
async function reentrant(): Task<void> {
    const state = new Rc<Cell<(() => void) | null>>(new Cell<(() => void) | null>(null));
    const token = state.clone();
    const pending = suspend(immediate, move((): void => {
        trace("detach");
        const cancel = token.value.replace(null);
        if (cancel !== null) { cancel(); }
    }));
    const stop = background(watch(move(pending)));
    state.value.set(move(stop));
    await sibling();
}
export async function main(): Task<void> {
    const owner = eventOwner();
    File.WriteAllText("owner", \`\${Environment.CurrentManagedThreadId()}\`);
    File.WriteAllText("trace", "");
    const action = mode();
    if (action !== "refuse" && action !== "stop" && action !== "live") {
        owner.failureListener(false, ordinary);
        owner.failureListener(true, task);
    }
    if (action === "live" || action === "unreferenced") {
        background(suspend(never, detach, question));
        return;
    }
    if (action === "kept") {
        background(short());
        await delay(10, true);
        trace("done");
        return;
    }
    if (action === "staged") {
        try { await suspend(staged, detach); }
        catch (error) { trace(error.message); }
        await sibling();
        return;
    }
    if (action === "reentrant") {
        await reentrant();
        return;
    }
    if (action === "twice") {
        await suspend(immediate, detach);
        trace("resume");
        return;
    }
    if (action === "main") {
        background(sibling());
        throw new Error("original");
    }
    if (action === "task" || action === "join" || action === "stop") {
        background(failed());
        if (action === "task") { background(sibling()); }
        else { await sibling(); }
    } else { uncaught(new Error("original")); }
    trace("after");
}`;

function project(main) {
    const cwd = mkdtempSync(join(tmpdir(), "failure offer "));
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), main);
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], { cwd, timeout: 60000 });
    const tool = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const build = spawnSync(process.execPath, [tool, "build"], { cwd, timeout: 60000, encoding: "utf8" });
    assert.equal(build.status, 0, build.stderr + build.stdout);
    moduleSource(cwd);
    const compile = spawnSync(
        "dotnet",
        ["build", "Example.csproj", "--no-restore", "--disable-build-servers", "-c", "Release"],
        { cwd, timeout: 60000, encoding: "utf8" },
    );
    assert.equal(compile.status, 0, compile.stderr + compile.stdout);
    return cwd;
}

function check(folder, mode, trace, failure = "") {
    const cwd = mkdtempSync(join(tmpdir(), "run offer "));
    const dll = join(folder, "bin/Release/net11.0/Example.dll");
    const result = spawnSync("dotnet", [dll], {
        cwd,
        env: { ...process.env, OFFER_MODE: mode },
        timeout: 5000,
        encoding: "utf8",
    });
    const read = name => readFileSync(join(cwd, name), "utf8");
    assert.equal(result.status, failure ? 1 : 0, mode + " " + (result.error ?? result.stderr));
    assert.equal(read("trace"), trace, mode);
    if (trace.includes("ordinary/") || trace.includes("task/")) {
        assert.equal(read("handler"), read("owner"), mode);
    } else {
        assert.equal(existsSync(join(cwd, "handler")), false, mode);
    }
    if (!failure) {
        assert.equal(result.stderr, "");
    } else {
        assert.equal(result.stderr.trim().split(/\r?\n/)[0], "Error: " + failure);
    }
}

test("the common registry offers failures once on the owner and retires subscriptions", () => {
    const cwd = project(program);
    assert.ok(!existsSync(join(cwd, "out/csharp/generated/Dispatch.cs")));
    assert.ok(!existsSync(join(cwd, "out/csharp/generated/Broker.cs")));
    check(cwd, "accept", "ordinary/original/after/");
    check(cwd, "refuse", "after/", "original");
    check(cwd, "throw", "ordinary/original/after/", "replacement");
    check(cwd, "main", "", "original");
    check(cwd, "task", "after/task/original/saved/");
    check(cwd, "join", "task/original/saved/after/");
    check(cwd, "stop", "", "original");
    check(cwd, "live", "question/detach/", "original");
    check(cwd, "unreferenced", "question/detach/");
    check(cwd, "kept", "short/done/");
    check(cwd, "staged", "registration/saved/");
    check(cwd, "twice", "registered/detach/resume/");
    check(cwd, "reentrant", "registered/detach/saved/");
});

test("selected offer is absent for a program without registry demand", () => {
    const cwd = project("export function main(): void {}");
    assert.ok(!existsSync(join(cwd, "out/csharp/generated/Dispatch.cs")));
});
