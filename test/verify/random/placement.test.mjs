import { test } from "node:test";
import assert from "node:assert/strict";
import { compileClient } from "../../../bootstrap/client.mjs";

test("Ticket places the test at Choose and keeps the request in its own frame", async () => {
    const api = await compileClient("test/verify/random/placement.tsonic.ts");
    for (const failure of [false, true]) assert.equal(api.ticketPrefixes(failure), true);
    for (const failure of [false, true]) for (const late of [false, true]) {
        assert.equal(api.placedTicket(failure, late), true, JSON.stringify({failure, late}));
    }
});

const source = () => compileClient("src/index.ts", { roots: ["test/verify/random/placement.tsonic.ts"] });
let client;

async function runner() {
    const api = await (client ??= source());
    return function trace(text, inspect = api.constructionTrace) {
        const project = api.createProject(false);
        api.limitSource(project, 10, 10000, 10000, 100);
        api.limitAnalysis(project, 512, 500000000, 100000);
        api.limitEvaluation(project, 10000000, 256, 33554432);
        api.addModule(project, "app", "entry", Buffer.from(text));
        api.nameModule(project, "entry.ts", "entry.ts");
        api.addRoot(project, "app", "entry");
        const result = api.checkSource(project);
        if (result.diagnostics.length) throw Error(result.diagnostics.map(d => d.code + "@" + d.site.start).join(","));
        assert.ok(result.program, JSON.stringify(result.issue ?? result.limit));
        return inspect(result.program);
    };
}

test("FirstStore is exact across branches, loop visits, moves and a failed old end", async () => {
    const trace = await runner();
    const { stores } = await client;
    const owner = "class Box { constructor() {} @drop close(this: mut<Box>): void {} } ";
    for (const [text, expected] of [
        ['export function f():void { let x = "a"; x = "b"; }', "FO"],
        ['export function f(b:boolean):void { let x:string; if (b) x = "a"; x = "b"; }', "FO"],
        ['export function f(b:boolean):void { let x:int32; while (b) x = 1; }', "O"],
        [owner + 'export function f():void { let x = new Box(); let prior = move(x); x = new Box(); }', "FF"],
        [owner + 'export function f():void { let x = new Box(); try { x = new Box(); } catch { x = new Box(); } }', "FOO"],
    ]) assert.equal(trace(text, stores), expected, text);
});

test("only a supplying read of an unchanged destination can give storage at Replace", async () => {
    const trace = await runner();
    const cases = [
        ['export function f(v:string):string { let x = v; x = x + "!"; return x; }', "[join:copy copy+ ]"],
        ['export function f(v:string):string { let x = v; x += "!"; return x; }', "[join:copy copy+ ]"],
        ['export function f(v:string,y:string):string { let x = v; x = y + "!"; return x; }', "[join:copy copy ]"],
        ['export function f(v:string,b:boolean):string { let x = v; x = x + (b ? "a" : "b"); return x; }', "[join:copy copy+ ]"],
        ['export function f(v:string,b:boolean):string { let x = v; x = (b ? x : x) + "!"; return x; }',
            "[join:choose choose:yes:no write:copy write:copy copy+ copy+ ]"],
        ['export function f():int32[] { let x:int32[] = []; x = [...x, 1]; return move(x); }',
            "[add:append append+:build:borrow build borrow:part part:borrow borrow ]"],
    ];
    const failures = [];
    for (const [text, expected] of cases) {
        try {
            const actual = trace(text);
            if (actual !== expected) failures.push({text, expected, actual});
        } catch (error) { failures.push({text, error: String(error)}); }
    }
    assert.deepEqual(failures, []);
});
