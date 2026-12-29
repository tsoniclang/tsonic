import { test } from "node:test";
import assert from "node:assert/strict";
import { compare } from "../src/compare.mjs";

// Ada's nine pairs share one module graph. The two imported definitions agree.
const run = "export function run(): void { design(); }";
const body = "export function run(): void { }";
const pick = type => `export function pick(x: ${type}): ${type}`;
const pairs = [
    [
        "alias",
        'import {A as Item} from "./one";\nexport function run(x: Item): void { design(); }',
        'import {B as Item} from "./two";\nexport function run(x: Item): void {}',
        3,
    ],
    ["blank", run, "// [lld] misplaced\n" + body, 5],
    ["blocklld", "/* [lld] states the rule */\n" + run, body, 0],
    ["bodycomment", "export function run(): void {\n// keep this\ndesign();\n}", body, 4],
    ["comments", "// first\n// second\n" + run, "// second\n// first\n" + body, 4],
    ["one", "export class A {}", "export class A {}", 0],
    [
        "overloads",
        ["int32", "string"].map(type => pick(type) + " { design(); }").join("\n"),
        ["string", "int32"].map(type => pick(type) + " { return x; }").join("\n"),
        3,
    ],
    ["probe", "export function run(): string { design(); }", "export function run(): int32 { return 2; }", 3],
    ["two", "export class B {}", "export class B {}", 0],
];
test("comparison probes locate the difference in each of nine files", () => {
    const tree = index => new Map(pairs.map(pair => [pair[0] + ".ts", pair[index]]));
    const findings = compare(tree(1), tree(2));
    for (const [name, , , code] of pairs) {
        const actual = findings.filter(f => f.file === name + ".ts");
        assert.deepEqual([...new Set(actual.map(f => f.rule))], code ? [code] : [], JSON.stringify(actual));
    }
});

function check(left, right, extra = []) {
    const withFile = text => new Map([["run.ts", text], ...extra]);
    return compare(withFile(left), withFile(right)).map(f => f.rule);
}

test("both sides have the same files, with one reserved stub", () => {
    for (const [a, b] of [
        [run, ""],
        ["", run],
    ]) {
        const files = s => new Map(s ? [["run.ts", s]] : []);
        assert.deepEqual(
            compare(files(a), files(b)).map(f => f.rule),
            [2],
        );
    }
    assert.deepEqual(
        compare(new Map([["design.ts", body]]), new Map()).map(f => f.rule),
        [3],
    );
    assert.throws(() => check("export function (", body), /run.ts:1/);
});

test("signatures resolve imports through aliases and re-exports", () => {
    const defs = [
        ["one.ts", "export class Id {}"],
        ["two.ts", "export class Id {}"],
        ["via.ts", 'export {Id as Key} from "./one.js";'],
    ];
    const ref = (mod, id) =>
        "import { " + id + ' } from "./' + mod + '.js"; export function use(a: ' + id + "): void {}";
    assert.deepEqual(check(ref("one", "Id"), ref("two", "Id"), defs), [3]);
    assert.deepEqual(check(ref("one", "Id"), ref("via", "Key"), defs), []);
});
test("modifiers, attributes, bounds, constants, members and overload order", () => {
    for (const [a, b] of [
        ["export const A=2;", "export const A=3;"],
        ["export const A=-1;", "export const A=+1;"],
        ["export type T={a:string};", "export type T={a:int32};"],
        ["export class A {private constructor(){}}", "export class A {constructor(){}}"],
        ["export class A {}", "export class A { fun():void{} }"],
        ["export function f<T extends A>():void{}", "export function f<T extends B>():void{}"],
        ["attr(a());" + run, "attr(b());" + body],
        [run, "attr(a());" + body],
        [pick("int32") + "{}" + pick("string") + "{}", pick("string") + "{}" + pick("int32") + "{}"],
        [run, body + body],
    ]) {
        assert.ok(check(a, b).includes(3), a);
    }
    assert.throws(
        () => check(pick("int32") + ";" + pick("string") + ";", pick("string") + ";" + pick("int32") + ";"),
        /run\.ts:1 <file> rule 1 SYN04/,
    );
    assert.deepEqual(check(run, body + "function helper(){}"), []);
    assert.deepEqual(check("export const k=0xffff;", "export const k=65_535;"), []);
});
test("kept steps and comments keep their nesting, multiplicity and order", () => {
    const inside = (a, b) => check(run.replace("design();", a), run.replace("design();", b));
    const kept = "if(ok){/* first */ a(); /* last */ b();}";
    assert.deepEqual(inside(kept, "log(); if(ok){/* first */ a();log(); /* last */ b();}"), []);
    for (const wrong of [
        "/* first */if(ok){a();/* last */b();}",
        "if(ok){a();/* first */ /* last */b();}",
        "if(ok){/* first */b();/* last */a();}",
        "if(ok){/* first */a();/* last */if(ok){b();}}",
    ]) {
        assert.deepEqual(inside(kept, wrong), [4]);
    }
    for (const text of ["design(x);", "return design();", "this.design();", "design<number>();", "/* a */ /* a */"]) {
        assert.deepEqual(inside(text, "/* a */"), [4]);
    }
    assert.throws(() => inside("design?.();", "/* a */"), /run\.ts:1 <file> rule 1 SYN03/);
    assert.deepEqual(inside("design();", "log();"), []);
});
test("marked comments are forbidden anywhere in code, unlike data", () => {
    for (const c of ["// [lld] notes\n", "/** [lld] notes */", "/* [lld] notes */"]) {
        assert.deepEqual(check(run, run.replace("design();", c)), [5]);
        assert.deepEqual(check(c + run, body), []);
    }
    assert.deepEqual(check(run, run.replace("design();", 'print("// [lld]");')), []);
});

test("a locally declared design function and a replacement stub never hide work", () => {
    const local = "function design():void {}";
    assert.deepEqual(check(local + run, local + body), [4]);
    const replacement = "export function design():never{throw new Error('different');}";
    assert.deepEqual(
        compare(new Map([["design.ts", replacement]]), new Map()).map(f => f.rule),
        [3],
    );
    assert.deepEqual(
        compare(new Map(), new Map([["new.ts", "// [lld] leaked\n" + body]])).map(f => f.rule),
        [5, 2],
    );
});
