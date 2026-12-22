import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

const types = `class Pixel { red:uint8; constructor(red:uint8){this.red=red;} }
class Image { pixel:Pixel; constructor(){this.pixel=new Pixel(0);} }`;

test("compound operations name one place, one right operand, one selected policy and no result value", () => {
    const operators = [
        ["+=", "Add", "Wrapping"], ["-=", "Subtract", "Wrapping"], ["*=", "Multiply", "Wrapping"],
        ["/=", "Divide", "Wrapping"], ["%=", "Remainder", "Wrapping"], ["&=", "BitAnd", "Exact"],
        ["|=", "BitOr", "Exact"], ["^=", "BitXor", "Exact"], ["<<=", "ShiftLeft", "Wrapping"],
        [">>=", "ShiftRight", "Exact"],
    ] as const;
    const statements = operators.map(([op]) => "channel " + op + " 1;").join("");
    const program = check("export function main():void{let channel:uint8=0;" + statements + "}").program();
    const { child, use, unit } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    for (const [position, [spelling, operator, policy]] of operators.entries()) {
        const node = child(child(body, position + 1), 0);
        const update = use(node);
        const left = use(child(node, 0));
        const right = use(child(node, 1));
        assert.equal(unit.node(node).value().children().count(), 2);
        assert.equal(update.kind(), "Compound", spelling);
        assert.equal(update.operator(), operator);
        assert.equal(update.arithmeticPolicy(), policy);
        assert.equal(update.operandDomain(), "UInt8");
        assert.equal(program.type(update.type()).value().kind(), "Void");
        assert.equal(left.kind(), "LocalPlace");
        assert.equal(left.local().same(child(body, 0)), true);
        assert.equal(program.type(right.type()).value().kind(), spelling.length === 3 ? "UInt32" : "UInt8");
        assert.equal(right.literalLow(), 1);
    }
});

test("nested fields keep their original stored locations for both assignment and update", () => {
    const program = check(types + `export function main():void {
        let view = new Image();
        view.pixel.red = 41;
        (view.pixel).red += 1;
        let ratio:float32 = 1;
        ratio *= 0.5;
    }`).program();
    const { child, item, use } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    const red = use(child(item(0), 1));
    const store = use(child(child(body, 1), 0));
    const update = use(child(child(body, 2), 0));
    const destination = use(child(update.node(), 0));
    assert.equal(store.kind(), "ReplaceField");
    assert.equal(store.declaration().same(red.declaration()), true);
    assert.equal(destination.kind(), "FieldPlace");
    assert.equal(destination.declaration().same(red.declaration()), true);
    const projection = use(child(child(destination.node(), 0), 0));
    assert.equal(projection.kind(), "FieldRead");
    assert.equal(use(child(projection.node(), 0)).local().same(child(body, 0)), true);
    const floating = use(child(child(body, 4), 0));
    assert.equal(floating.operandDomain(), "Float32");
    assert.equal(floating.arithmeticPolicy(), "IEEE");
});

test("a writable path requires an initialized, writable root and every intervening field", () => {
    for (const body of ["const p=new Pixel(1); p.red=1;", "const p=new Pixel(1); p.red+=1;",
        "const view=new Image(); view.pixel.red+=1;", "new Pixel(1).red=3;"]) {
        assert.equal(check(types + "export function main():void{" + body + "}").diagnostics().at(0).code(), "FIELD06");
    }
    const cases = [
        ["function f(p:Pixel):void{p.red+=1;}", "FIELD06"],
        ["function f():void{let p:Pixel;p.red=1;}", "LOCAL01"],
        ["function f():void{let n:int32;n+=1;}", "LOCAL01"],
        ["function f():void{const n=1;n+=1;}", "LOCAL02"],
        ["function f():void{let n=1;n+=true;}", "BODY03"],
        ["function f():void{let n=1.0;n&=1;}", "BODY03"],
        ["function f():void{let n:uint8=1;n<<=8;}", "NUM04"],
        ["class C{x:int32;constructor(){this.x+=1;this.x=1;}}", "FIELD05"],
        ["class C{readonly x:int32;constructor(){this.x=1;this.x+=1;}}", "FIELD06"],
        ["class C{readonly p:Pixel;constructor(){this.p=new Pixel(1);this.p.red+=1;}}", "FIELD06"],
    ] as const;
    for (const [text, code] of cases) {
        const result = check(types + text + good);
        assert.equal(result.kind(), Rejected, text);
        assert.equal(result.diagnostics().at(0).code(), code, text);
    }
});

test("constant-count knowledge follows the immutable source binding, never a mutable name or ordinary call", () => {
    const run = (decl: string, amount: string) => check("function get():uint32{return 8;}" +
        "export function main():void{let value:uint8=1;" + decl + "value<<=" + amount + ";}");
    const immutable = "const base:uint32=4;const amount=base+base;";
    for (const decl of ["let amount:uint32=8;", "const amount=get();", "const amount:uint32=1/0;"]) {
        assert.equal(run(decl, "amount").kind(), Accepted);
    }
    assert.equal(run(immutable, "(false ? amount : 2)").kind(), Accepted);
    assert.equal(run(immutable, "(true ? 8 : get())").kind(), Accepted);
    for (const amount of ["amount", "base+4", "(false ? 2 : amount)"]) {
        const result = run(immutable, amount);
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().at(0).code(), "NUM04");
        assert.equal(result.diagnostics().at(0).actual(), 8);
    }
});

test("shared constant dependencies are linear across uses, with untaken eligibility separate from evaluation", () => {
    let declarations = "const part0:uint32=0;";
    const depth = 600;
    for (let index = 1; index <= depth; index += 1) {
        const prev = "part" + (index - 1);
        declarations += "const part" + index + "=" + prev + "+" + prev + ";";
    }
    const name = "part" + depth;
    const inspect = (leaf: string, work: number) => {
        const text = "export function main():void{let n:uint8=0;" + declarations.replace("uint32=0", "uint32=" + leaf)
            + "n<<=false?" + name + ":0;" + ("n<<=" + name + ";").repeat(50) + "}";
        return check(text, new ProjectLimits(1, text.length, 10000, 2, 50, work, 0xffff_ffff, evaluation));
    };
    assert.equal(inspect("0", 60000).kind(), Accepted);
    assert.equal(inspect("1/0", 60000).kind(), Accepted);
    assert.equal(inspect("0", 1).kind(), Limited);
    const later = "export function main():void{const x:uint32=8;let n:uint8=1;n<<=true?0:x;n<<=x;}";
    assert.equal(check(later).diagnostics().at(0).code(), "NUM04");
});

test("work refusal names each crossed constant edge and a repeated count reuses the same initializer", () => {
    const text = "export function main():void{const size:uint32=2+3;let n:int32=2;n<<=size;n>>=size;}";
    const positions: number[] = [];
    let accepted = false;
    for (let work = 0; work <= 500; work += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 200, 5, 20, work, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            accepted = true;
            break;
        }
        assert.equal(result.kind(), Limited);
        const site = result.limit().site();
        if (site.operation() === "constant") positions.push(site.span()?.start() ?? -1);
        assert.throws(() => result.program());
    }
    assert.equal(accepted, true);
    const first = text.indexOf("size;", text.indexOf("<<="));
    const init = text.indexOf("2+3");
    assert.deepEqual(positions, [first, init, init, init + 2, text.lastIndexOf("size;"), init]);
});
