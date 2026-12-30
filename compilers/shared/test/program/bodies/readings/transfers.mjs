import assert from "node:assert/strict";
import { selection } from "../readings.mjs";
import { bodyText } from "./text.mjs";

function selected(api, source, name, expected) {
    const result = selection(api, { library: true, source }, "run");
    const body = api.textBody(result, "run", null);
    const text = bodyText(api, body);
    const binding = text.split("\n").find(line => /^b\d+ /.test(line) && line.includes(' name="' + name + '" '));
    assert.ok(binding, source);
    const root = binding.split(" ")[0];
    const answers = Array.from(
        text.matchAll(/expression=x(\d+) access=(CopyValue|Lend|MoveValue) mode=\{[^}]*\} place=\{root=(b\d+) path=/g),
    )
        .filter(m => m[3] === root)
        .sort((a, b) => Number(a[1]) - Number(b[1]))
        .map(m => m[2]);
    assert.deepEqual(answers, expected, source);
    return api.textBinding(body, Number(root.slice(1))).storage;
}

const take = "function take(x: owned<string>): int32 { return 1; }";
const moved = "MoveValue";
const copy = "CopyValue";
const lend = "Lend";

export function transferPaths(api) {
    const input = selected(api, "export function run(x: owned<string>): string {return x;}", "x", [moved]);
    assert.equal(input.readOnlyInput, false);
    selected(api, "export function run(x: string): string {return x;}", "x", [copy]);
    selected(api, "export function run(x: int32): int32 {return x;}", "x", [copy]);
    selected(
        api,
        "export function run(x: owned<string>, flag: boolean): string {if (flag) return x; else return x;}",
        "x",
        [moved, moved],
    );
    selected(
        api,
        "export function run(x: owned<string>, flag: boolean): string {const y = x; if (flag) return x; return y;}",
        "x",
        [copy, moved],
    );
    selected(
        api,
        take + "export function run(x: owned<string>): int32 {let n:int32=0; while(n<2){ n += take(x); } return n;}",
        "x",
        [copy],
    );
    selected(
        api,
        take + 'export function run(): int32 {let x="a"; let n:int32=0; while(n<2){ n += take(x); x="z"; } return n;}',
        "x",
        [moved],
    );
}

export function transferReads(api) {
    const pair = 'class Pair { left:string; right:string; constructor(){ this.left="a"; this.right="b"; } }';
    const field = selected(
        api,
        pair + "export function run(x: owned<Pair>): string { const y=x.left; return y+x.right; }",
        "x",
        [moved, lend],
    );
    assert.equal(field.partial, true);
    selected(api, pair + "export function run(x: owned<Pair>): string { const y=x.left; return y+x.left; }", "x", [
        copy,
        lend,
    ]);
    selected(api, 'export function run(x: owned<string>): string { return x + "a" + x; }', "x", [lend, lend]);
    selected(api, "export function run(x: owned<string>, y: owned<string>): boolean {return x === y;}", "x", [lend]);
    selected(
        api,
        'function change(x: mut<string>): string {x="new";return "y";} export function run(): boolean {let x="old";return x===change(x);}',
        "x",
        [copy, lend],
    );
}

export function transferExits(api) {
    const fail =
        'function consume(s:owned<string>,fail:boolean): string {if(fail) throw new Error("failed");return s;}';
    selected(
        api,
        fail +
            "export function run(x: owned<string>,fail:boolean): string {try{return consume(x,fail);}catch(e){return x;}}",
        "x",
        [copy, moved],
    );
    selected(api, take + "export function run(x: owned<string>): string {try{return x;}finally{take(x);}}", "x", [
        copy,
        moved,
    ]);
}
