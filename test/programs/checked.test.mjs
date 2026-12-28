import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { providerProject } from "../support/project.mjs";

const { shutdown } = await import(new URL("../test/cases/command/shutdown.mjs", import.meta.resolve("@tsonic/host/build")));

function trace({source, trace, code, error}) {
    const cwd = providerProject(source, [
        ["node-csharp",process.env.TSONIC_NODE_CSHARP ?? resolve("../node-csharp")],
        ["globals-csharp",process.env.TSONIC_GLOBALS_CSHARP ?? resolve("../globals-csharp")]
    ]);
    const options = {cwd, timeout:90000, encoding:"utf8"};
    execFileSync("dotnet",["restore","Example.csproj","--disable-parallel"],options);
    execFileSync(process.execPath,[resolve(process.env.TSONIC_CSHARP_COMMAND),"build"],options);
    execFileSync("dotnet",["build","Example.csproj","-c","Release","--no-restore","--disable-build-servers"],options);
    const run = spawnSync("dotnet",["bin/Release/net11.0/Example.dll"],{...options,timeout:15000});
    if (run.error) throw run.error;
    assert.equal(run.status,code,run.stderr);
    if (error) assert.ok(run.stderr.includes(error),run.stderr);
    else assert.equal(run.stderr,"");
    assert.equal(readFileSync(join(cwd,"trace"),"utf8"),trace);
}

for (const sample of shutdown) test("shutdown " + sample.name, () => trace(sample));

// The child cannot complete on its own. A waiting close would time out.
// The iterator's failure bypasses the enclosing source catch during close.
for (const departure of ["break;",'throw new Error("body");']) {
    test("C# closes a pending child before the iterator's failing end on " + departure, () => trace({
        code:0,
        trace:"start\nitem\nchild\nend\ncleanup\n",
        source:`import { appendFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
async function child(): Task<void> {
    appendFileSync("trace","start\\n");
    try { while (true) await setImmediate(); }
    finally { appendFileSync("trace","child\\n"); }
}
async function* stream(): AsyncSequence<int32> {
    try {
        try {
            const pending = child();
            yield 1;
            await move(pending);
        } finally {
            appendFileSync("trace","end\\n");
            throw new Error("cleanup");
        }
    } catch (error) { appendFileSync("trace","caught inside\\n"); }
}
export async function main(): Task<void> {
    try {
        for await (const n of stream()) {
            if (n === 1) appendFileSync("trace","item\\n");
            ${departure}
        }
    } catch (error) { appendFileSync("trace",error.message + "\\n"); }
}`
    }));
}

test("entry loans survive continue, break and their finalizers", () => trace({
    code:0,
    trace:"aA\nbB\n",
    source:`import { appendFileSync } from "node:fs";
export function main(): void {
    let map = new Map<string,string>();
    map.set("a","A"); map.set("b","B"); map.set("c","C");
    for (const {key,value} of map) {
        try { if (key === "a") continue; break; }
        finally { appendFileSync("trace",key + value + "\\n"); }
    }
}`
}));

test("a call retains its first argument across the second argument's wait", () => trace({
    code:0,
    trace:"local!\ninline!\n",
    source:`import { appendFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
class Name {
    text:string;
    constructor(text:string) { this.text = text; }
}
function log(value: Name, suffix:string): void {
    appendFileSync("trace",value.text + suffix + "\\n");
}
async function step(): Task<string> { await setImmediate(); return "!"; }
export async function main(): Task<void> {
    const local = new Name("local");
    log(local,await step());
    log(new Name("inline"),await step());
}`
}));

test("recursive list and map fields load as closed CLR types", () => trace({
    code:0,
    trace:"ok\n",
    source:`import { appendFileSync } from "node:fs";
class Leaf {
    readonly n:int32;
    constructor(n:int32) { this.n = n; }
}
class Rows {
    items:Value[];
    constructor(items:owned<Value[]>) { this.items = move(items); }
}
class Dict {
    entries:Map<string,Value>;
    constructor(entries:owned<Map<string,Value>>) { this.entries = move(entries); }
}
type Value = Leaf | Rows | Dict;
function count(v:Value):uint32 {
    if (is<Rows>(v)) return v.items.count;
    if (is<Dict>(v)) return v.entries.count;
    return 0;
}
export function main():void {
    let entries = new Map<string,Value>();
    entries.set("one",new Leaf(1));
    let a:Value[] = [new Dict(move(entries))];
    if (count(new Rows(move(a))) !== 1) throw new Error("recursive");
    appendFileSync("trace","ok\\n");
}`
}));

test("atomic claims preserve shared identity and integer widths", () => trace({
    code:0,
    trace:"ok\n",
    source:`import { appendFileSync } from "node:fs";
export function main(): void {
    const top:uint64 = 18446744073709551615;
    const owner = new Shared<Atomic<uint64>>(new Atomic<uint64>(top));
    const second = copy(owner);
    if (second.value.compareExchange(top,2) !== top || owner.value.load() !== 2) throw new Error("claim");
    owner.value.store(top);
    if (second.value.load() !== top) throw new Error("alias");
    const wide = new Atomic<uint32>(4294967295);
    if (wide.compareExchange(4294967295,0) !== 4294967295 || wide.load() !== 0) throw new Error("wide");
    const small = new Atomic<int8>(-128);
    if (small.compareExchange(-128,127) !== -128 || small.load() !== 127) throw new Error("small");
    appendFileSync("trace","ok\\n");
}`
}));
