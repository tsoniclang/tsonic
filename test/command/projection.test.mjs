import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { application } from "../support/project.mjs";

function command(cwd, action, expected = 0) {
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath,[entry, action],{cwd,timeout:60000,encoding:"utf8"});
    if (result.error) throw result.error;
    const report = result.stdout + result.stderr;
    assert.equal(result.status, expected, report);
    return report;
}

function library(names, source) {
    const cwd = mkdtempSync(join(tmpdir(), "public forms "));
    command(cwd,"new");
    application(cwd);
    writeFileSync(join(cwd,"tsonic.json"), JSON.stringify({targets:{csharp:{exports:{"src/main.ts":names}}}}));
    writeFileSync(join(cwd,"src/main.ts"), source);
    return cwd;
}

function run(cwd, caller) {
    command(cwd,"build");
    const manifest = JSON.parse(readFileSync(join(cwd,"out/csharp/manifest.json"),"utf8"));
    const owner = manifest.exports[0].type;
    writeFileSync(join(cwd,"Probe.cs"), `using System;
using Api = ${owner};
${caller}`);
    const report = execFileSync("dotnet",["run","--project","Example.csproj","-c","Release"],
        {cwd, timeout:90000, encoding:"utf8"});
    assert.doesNotMatch(report,/warning [A-Z]+[0-9]+/);
}

test("spans borrow scalar data and converted slices write back before release", () => {
    const cwd = library(["first","write","replaceWord"], `
export function first(xs: Slice<int32>): int32 { return xs[0]; }
export function write(xs: mut<Slice<int32>>): void { xs[0] = 19; }
export function replaceWord(xs: mut<Slice<string>>): void { xs[0] = "after"; }`);
    run(cwd,`class Probe {
    static void Main() {
        Span<int> xs = stackalloc int[2] { 9, 13 };
        if (Api.first(xs[1..]) != 13) throw new Exception("read");
        Api.write(xs);
        if (xs[0] != 19) throw new Exception("write");
        string[] words = ["before", "kept"];
        Api.replaceWord(words);
        if (words[0] != "after" || words[1] != "kept") throw new Exception("convert");
    }
}`);
});

test("reads of scalars and small records become CLR values", () => {
    const cwd = library(["bit","pair"], `class Pair implements ImplicitlyCopyable {
    x: int32;
    y: int32;
    constructor(x:int32, y:int32) { this.x = x; this.y = y; }
}
export function bit(x: int32): borrow<int32, x> { return x; }
export function pair(x: Pair): borrow<Pair, x> { return x; }`);
    run(cwd,`class Probe {
    static void Main() {
        if (Api.bit(31) != 31) throw new Exception("scalar");
        var p = Api.pair(new() { x=2, y=3 });
        if (p.x != 2 || p.y != 3) throw new Exception("record");
    }
}`);
});
