import assert from "node:assert/strict";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import test from "node:test";
import { processApplication } from "../support/process-slot.mjs";
import { endpointApplication } from "../support/executor.mjs";

// Use only the checked contract. The worker must observe a wake from
// close before it can publish its result. The common broker owns the
// independent direction and generation rules.
const table = `import { keep } from "./lib";
import { Atomic } from "lang:threads";
import { Shared } from "lang:sharing";
import { Copyable } from "lang:capabilities";
import { Endpoint as Port } from "./io";
type Resume = (error: owned<Error | null>) => void;
declare function suspend(register: owned<(resume: owned<Resume>) => void>,
    detach: owned<() => void>, live: owned<() => boolean>): Task<void>;

class State {
    readonly phase: Atomic<int32>;
    constructor() { this.phase = new Atomic<int32>(0); }
}
export class Handle implements Copyable {
    readonly state: Shared<State>;
    constructor() { this.state = keep<State>(() => new State()); }
}
export function create(): Handle { return new Handle(); }
export function notify(handle: Handle): void { handle.state.value.phase.store(2); }
export function park(ms: int32, depth: uint32): boolean {
    const state = copy(create().state);
    if (ms === 0 || state.value.phase.load() !== 0) return false;
    state.value.phase.store(1);
    while (state.value.phase.load() === 1) {}
    return true;
}
export function cancel(port: Port): void {
    const state = copy(create().state);
    if (state.value.phase.load() !== 2) throw new Error("late or missing wake");
    state.value.phase.store(3);
}
export function retire(): void {}
export function idle(): int64 { return 0; }
function register(resume: owned<Resume>): void {}
export function next(port: Port, writing: boolean, live: owned<() => boolean>): Task<void> {
    const lease = port.acquire();
    return suspend(register, move((): void => {
        if (lease.descriptor() !== 1) throw new Error("lease ended before detach");
    }), move(live));
}`;

const names = ["Socket", "Registration", "Mutex", "Text", "List", "Task", "String"];
const products = names.map(name => `class ${name} {
    readonly value: int32;
    constructor(value: int32) { this.value = value; }
}`).join("\n") + `
export function verify(value: int32): void {
${names.map(name => `    if (new ${name}(value).value !== value) throw new Error("${name}");`).join("\n")}
}`;

const source = `import { pooled } from "support:lib";
import { Mutex } from "lang:threads";
import { verify } from "./names";
import { standard, close, Endpoint } from "support:io";
import { create, next } from "support:table";
function stop(port: owned<Endpoint>): boolean {
    const state = copy(create().state);
    while (state.value.phase.load() === 0) {}
    close(port);
    return state.value.phase.load() >= 2;
}
function live(): boolean { return true; }
export async function main(): Task<void> {
    const values: int32[] = [1];
    const mutex = new Mutex<int32>(values[0]);
    {
        using guard = mutex.lock();
        verify(guard.value);
    }
    const port = standard(1);
    const pending = next(port, false, live);
    if (!await pooled<boolean>(() => stop(move(port)))) throw new Error("missed wake");
    if (create().state.value.phase.load() !== 3) throw new Error("missed owner cancellation");
}`;

test("closing on a worker wakes a sleeping owner before publishing the worker result", () => {
    const cwd = processApplication();
    endpointApplication(cwd);
    const directory = join(cwd, "node_modules/runtime-support/src");
    for (const file of ["lib.ts", "lib.rules.json"]) copyFileSync(join(cwd,"src",file),join(directory,file));
    writeFileSync(join(directory,"table.ts"),table);
    writeFileSync(join(directory,"table.rules.json"),JSON.stringify({suspend:{
        runtime:"task.suspend", thread:"program", requires:"nothing", reenters:true,
        fails:true, failslater:true, failsclose:true, inputs:[
            {keeps:false,calls:["during"],accepts:"native"},
            {keeps:true,calls:["later"],accepts:"native"},
            {keeps:true,calls:["later","repeated"],accepts:"native"}
        ]
    }}));
    writeFileSync(join(cwd,"src/names.ts"),products);
    writeFileSync(join(cwd,"src/main.ts"),source);
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const options = {cwd,timeout:60000};
    execFileSync("dotnet", ["restore","Example.csproj","--disable-build-servers"], options);
    execFileSync(process.execPath,[entry,"build"],options);
    const types = readFileSync(join(cwd,"out/csharp/generated/Types0.cs"),"utf8");
    for (const name of names) assert.match(types, new RegExp("struct " + name + "\\b"));
    execFileSync("dotnet", ["build","Example.csproj","-c","Release","--no-restore","--disable-build-servers"],options);
    execFileSync("dotnet", ["bin/Release/net11.0/Example.dll"], {cwd,timeout:10000});
});
