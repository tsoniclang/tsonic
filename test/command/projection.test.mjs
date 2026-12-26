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

test("maps and sets copy through the read-only CLR interfaces in enumeration order", () => {
    const cwd = library(["entries","keys","order"], `
export function entries(input: owned<Map<string,string>>): Map<string,string> { return move(input); }
export function keys(input: owned<Set<int32>>): Set<int32> { return move(input); }
export function order(input: Map<string,int32>): int32 {
    let n: int32 = 0;
    for (const entry of input) n = n * 10 + entry.value;
    return n;
}`);
    run(cwd,`using System.Collections.Generic;
class Probe {
    static void Main() {
        IReadOnlyDictionary<string,string> source = new Dictionary<string,string>{{"a","one"},{"b","two"}};
        Dictionary<string,string> result = Api.entries(source);
        result["a"] = "new";
        if (source["a"] != "one" || result["b"] != "two") throw new Exception("aliases");
        IReadOnlySet<int> keys = new SortedSet<int> { 9, 3 };
        HashSet<int> copy = Api.keys(keys);
        if (!copy.Remove(3) || !keys.Contains(3) || copy.Count != 1) throw new Exception("set");
        var sorted = new SortedDictionary<string,int> { ["b"] = 2, ["a"] = 1 };
        if (Api.order(sorted) != 12) throw new Exception("input order");
    }
}`);
});

test("public names follow classes, aliases and structure across selections", () => {
    let prior;
    for (const more of [false,true]) {
        const cwd = library([...(more ? ["add"] : []),"weigh","width","box"], `
export function add(x:{zone:string}):string { return x.zone; }
export type Weight = {grams:uint32};
export type Mass = Weight;
export class Box { n:int32; constructor(n:int32){ this.n=n; } }
export function weigh(x:Weight):uint32 { return x.grams; }
export function width(x:{width:int32}):int32 { return x.width; }
export function box(x:Box):int32 { return x.n; }`);
        run(cwd,`class Probe {
    static void Main() {
        if (Api.weigh(new(){grams=31}) != 31 || Api.width(new(){width=8}) != 8 ||
            Api.box(new(){n=7}) != 7) throw new Exception();
    }
}`);
        const {exports, types} = JSON.parse(readFileSync(join(cwd,"out/csharp/manifest.json"),"utf8"));
        assert.match(exports[0].type,/\.main$/);
        assert.ok(types.some(t => t.name === "Box" && t.origin.source === "main.ts"));
        assert.deepEqual(types.find(t => t.name === "Weight")?.aliases, ["Mass"]);
        const record = types.find(t => t.parts.includes("width: int"));
        assert.match(record.name,/^Record_[0-9a-f]{8}$/);
        if (more) assert.equal(record.name, prior);
        prior = record.name;
    }
});
