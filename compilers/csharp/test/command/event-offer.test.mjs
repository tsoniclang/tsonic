import { application, moduleSource } from "../support/project.mjs";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

const roles = `import { attr, native } from "lang:attributes";
attr(native({runtime:"timer.start", thread:"program", requires:"nothing", reenters:false,
    fails:true, failslater:true, failsclose:true}));
export declare function delay(ms: uint32, referenced: boolean): Task<void>;
attr(native({runtime:"task.suspend", thread:"program", requires:"nothing", reenters:true,
    fails:true, failslater:true, failsclose:true}), {
    register:native({keeps:false,calls:["during"],accepts:"native"}),
    detach:native({keeps:true,calls:["later"],accepts:"native"}),
    referenced:native({keeps:true,calls:["later","repeated"],accepts:"native"})
});
export declare function suspend(register: owned<(resume: owned<(error: owned<Error | null>) => void>) => void>,
    detach: owned<() => void>, referenced: owned<() => boolean>): Task<void>;
attr(native({runtime:"task.background", thread:"program", requires:"nothing", reenters:false, fails:true}),
    {task:native({keeps:true})});
export declare function background(task: owned<Task<void>>): () => void;
attr(native({runtime:"task.uncaught", thread:"program", requires:"nothing", reenters:true, fails:false}),
    {error:native({keeps:true})});
export declare function uncaught(error: owned<Error>): void;
`;

const registry = `
import { Environment } from "System";
import { File } from "System.IO";
export class Registry implements Copy {}
export function registry(): Registry { return new Registry(); }
export function dispatch(error: owned<Error>, task: boolean): void {
    const mode = Environment.GetEnvironmentVariable("OFFER_MODE") ?? "";
    File.AppendAllText("trace", (task ? "task/" : "ordinary/") + error.message + "/");
    File.WriteAllText("handler", \`\${Environment.CurrentManagedThreadId()}\`);
    if (mode === "throw") throw new Error("replacement");
    if (mode === "refuse" || mode === "live" || mode === "stop") throw move(error);
}`;

const program = `
import { registry } from "support:events";
import { delay, suspend, background, uncaught } from "./roles";
import { Environment } from "System";
import { File } from "System.IO";

async function failed(): Task<void> { throw new Error("original"); }
async function sibling(): Task<void> {
    await delay(1, true);
    File.AppendAllText("trace", "saved/");
}
function question(): boolean {
    uncaught(new Error("original"));
    if (Environment.ExitCode() !== 1) throw new Error("late status");
    File.AppendAllText("trace", "question/");
    return true;
}
function detach(): void {
    if (Environment.ExitCode() !== 1) throw new Error("late exit");
    File.AppendAllText("trace", "detach/");
}
export async function main(): Task<void> {
    registry();
    File.WriteAllText("owner", \`\${Environment.CurrentManagedThreadId()}\`);
    const mode = Environment.GetEnvironmentVariable("OFFER_MODE") ?? "";
    if (mode === "live") {
        background(suspend((resume: owned<(error: owned<Error | null>) => void>): void => {}, detach, question));
        return;
    }
    if (mode === "main") {
        background(sibling());
        throw new Error("original");
    }
    if (mode === "task" || mode === "join" || mode === "stop") {
        background(failed());
        if (mode === "task") background(sibling());
        else await sibling();
    } else uncaught(new Error("original"));
    File.AppendAllText("trace", "after/");
}`;

function project(main) {
    const cwd = mkdtempSync(join(tmpdir(), "failure offer "));
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ private: true, dependencies: { "runtime-support": "1.0.0" } }),
    );
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), main);
    writeFileSync(join(cwd, "src/roles.ts"), roles);
    writeFileSync(join(cwd, "node_modules/runtime-support/src/events.ts"), registry);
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
    assert.equal(read("handler"), read("owner"), mode);
    if (!failure) {
        assert.equal(result.stderr, "");
    } else {
        assert.equal(result.stderr.trim().split(/\r?\n/)[0], "Error: " + failure);
    }
}

test("selected offer follows the registry independently of the broker and is called once per failure", () => {
    const cwd = project(program);
    assert.ok(existsSync(join(cwd, "out/csharp/generated/Dispatch.cs")));
    assert.ok(!existsSync(join(cwd, "out/csharp/generated/Broker.cs")));
    check(cwd, "accept", "ordinary/original/after/");
    check(cwd, "refuse", "ordinary/original/after/", "original");
    check(cwd, "throw", "ordinary/original/after/", "replacement");
    check(cwd, "main", "ordinary/original/saved/");
    check(cwd, "task", "after/task/original/saved/");
    check(cwd, "join", "task/original/saved/after/");
    check(cwd, "stop", "task/original/", "original");
    check(cwd, "live", "ordinary/original/question/detach/", "original");
});

test("selected offer is absent for a program without registry demand", () => {
    const cwd = project("export function main(): void {}");
    assert.ok(!existsSync(join(cwd, "out/csharp/generated/Dispatch.cs")));
});
