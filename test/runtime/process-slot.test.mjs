import { processApplication } from "../support/process-slot.mjs";
import { moduleSource } from "../support/project.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";

const workers = Array.from({length: 8}, (_, i) => "pending" + i);
const source = `import { keep, other, pooled } from "./lib";
import { Atomic } from "lang:threads";
import { Shared } from "lang:sharing";
class Start {
    readonly entered: Atomic<boolean>;
    readonly waiting: Atomic<int32>;
    readonly creations: Atomic<int32>;
    constructor() {
        this.entered = new Atomic<boolean>(false);
        this.waiting = new Atomic<int32>(0);
        this.creations = new Atomic<int32>(0);
    }
}
class State {
    readonly callers: Atomic<int32>;
    readonly answer: int32;
    constructor(n: int32) { this.answer = n; this.callers = new Atomic<int32>(0); }
}
function increment(n: Atomic<int32>): void {
    while (true) {
        const seen = n.load();
        if (n.compareExchange(seen, seen + 1) === seen) return;
    }
}
function start(): Shared<Start> { return keep<Start>(() => new Start()); }
function fail(): State {
    const flag = start();
    flag.value.entered.store(true);
    while (flag.value.waiting.load() !== 8) {}
    throw new Error("retry");
}
function first(): boolean {
    try { keep<State>(fail); }
    catch (error) { return error.message === "retry"; }
    return false;
}
function create(): State {
    increment(start().value.creations);
    return new State(42);
}
function enter(): int32 {
    const flag = start();
    while (!flag.value.entered.load()) {}
    increment(flag.value.waiting);
    const owner = other<State>(create);
    increment(owner.value.callers);
    return owner.value.answer;
}
export async function main(): Task<void> {
    const blocked = pooled<boolean>(first);
    ${workers.map(name => `const ${name} = pooled<int32>(enter);`).join("\n    ")}
    if (!(await move(blocked))) throw new Error("lost failure");
    ${workers.map(name => `if (await move(${name}) !== 42) throw new Error("partial publication");`).join("\n    ")}
    const state = keep<State>(create);
    if (state.value.callers.load() !== 8 || start().value.creations.load() !== 1) throw new Error("lifetime");
}`;

test("process storage publishes after failure and copies once per competing caller", () => {
    const cwd = processApplication();
    writeFileSync(join(cwd, "src/main.ts"), source);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], {cwd, timeout: 60000});
    assert.match(moduleSource(cwd), /ProcessCells\.S\d+\.Get/);
    const file = join(cwd, "out/csharp/generated/ProcessCells.cs");
    const cells = readFileSync(file, "utf8");
    assert.equal(cells.match(/LazyInitializer\.EnsureInitialized/g)?.length, 2);
    assert.equal(cells.match(/Monitor\.IsEntered/g)?.length, 2);
    assert.equal(cells.match(/\.Copy\(value\);/g)?.length, 2);
    assert.ok(!existsSync(join(cwd, "out/csharp/runtime/sharing/ProcessSlot.cs")));
    execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Example.csproj"],
        {cwd, timeout: 45000, stdio: "inherit"});
});
