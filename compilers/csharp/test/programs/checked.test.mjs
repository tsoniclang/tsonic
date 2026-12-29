import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { providerProject } from "../support/project.mjs";

const { shutdown } = await import(
    new URL("../../../cli/command/test/shutdown.mjs", import.meta.resolve("@tsonic/host/build"))
);

function trace({ source, trace, code, error }) {
    const cwd = providerProject(source, [
        ["node-native", process.env.TSONIC_NODE_NATIVE ?? resolve("../../libs/modules/node/native")],
        ["globals-native", process.env.TSONIC_GLOBALS_NATIVE ?? resolve("../../libs/modules/js/native")],
    ]);
    const options = { cwd, timeout: 90000, encoding: "utf8" };
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-parallel"], options);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], options);
    execFileSync(
        "dotnet",
        ["build", "Example.csproj", "-c", "Release", "--no-restore", "--disable-build-servers"],
        options,
    );
    const run = spawnSync("dotnet", ["bin/Release/net11.0/Example.dll"], { ...options, timeout: 15000 });
    if (run.error) {
        throw run.error;
    }
    assert.equal(run.status, code, run.stderr);
    if (error) {
        assert.ok(run.stderr.includes(error), run.stderr);
    } else {
        assert.equal(run.stderr, "");
    }
    assert.equal(readFileSync(join(cwd, "trace"), "utf8"), trace);
}

for (const sample of shutdown) {
    test("shutdown " + sample.name, () => trace(sample));
}

// The child cannot complete on its own. A waiting close would time out.
// The iterator's failure bypasses the enclosing source catch during close.
for (const departure of ["break;", 'throw new Error("body");']) {
    test("C# closes a pending child before the iterator's failing end on " + departure, () =>
        trace({
            code: 0,
            trace: "start\nitem\nchild\nend\ncleanup\n",
            source: `import { AsyncSequence } from "lang:sequences";
import { appendFileSync } from "node:fs";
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
}`,
        }),
    );
}

test("a call retains its first argument across the second argument's wait", () =>
    trace({
        code: 0,
        trace: "local!\ninline!\n",
        source: `import { appendFileSync } from "node:fs";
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
}`,
    }));

test("recursive list fields load as closed CLR types", () =>
    trace({
        code: 0,
        trace: "ok\n",
        source: `import { appendFileSync } from "node:fs";
class Leaf {
    readonly n:int32;
    constructor(n:int32) { this.n = n; }
}
class Rows {
    items:Value[];
    constructor(items:owned<Value[]>) { this.items = move(items); }
}
type Value = Leaf | Rows;
function count(v:Value):uint32 {
    if (is<Rows>(v)) return v.items.len();
    return 0;
}
export function main():void {
    let a:Value[] = [new Leaf(1)];
    if (count(new Rows(move(a))) !== 1) throw new Error("recursive");
    appendFileSync("trace","ok\\n");
}`,
    }));
