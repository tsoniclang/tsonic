import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

test("local slots distinguish declared storage, its first write, a replacement and a copy out", () => {
    const text = `function step(input:uint8):uint8 {
        let count:uint8;
        count=input;
        count=count+1;
        const saved=count;
        return saved;
    }`;
    const program = check(text + good).program();
    const { use, item, child } = observe(program);
    const body = program.entry(use(item(0)).entry()).value().body();
    const slot = child(body, 0);
    const first = use(child(child(body, 1), 0));
    const replace = use(child(child(body, 2), 0));
    const read = use(child(child(replace.node(), 1), 0));
    const copy = use(child(child(body, 3), 1));
    const result = use(child(child(body, 4), 0));
    assert.equal(use(slot).kind(), "DeclareLocal");
    assert.equal(use(child(slot, 0)).kind(), "LocalName");
    assert.equal(use(child(first.node(), 1)).kind(), "ParameterCopy");
    assert.equal(first.kind(), "InitializeLocal");
    assert.equal(replace.kind(), "ReplaceLocal");
    assert.equal(read.kind(), "LocalRead");
    assert.equal(copy.kind(), "LocalCopy");
    assert.equal(result.kind(), "LocalCopy");
    assert.equal(result.local().same(child(body, 3)), true);
    for (const assignment of [first, replace]) {
        const target = use(child(assignment.node(), 0));
        assert.equal(target.kind(), "LocalPlace");
        assert.equal(target.local().same(slot), true);
        assert.equal(assignment.local().same(slot), true);
        assert.equal(program.type(assignment.type()).value().kind(), "Void");
    }
    for (const target of [use(slot), use(child(slot, 0)), read, copy]) {
        assert.equal(target.local().same(slot), true);
        assert.equal(target.type().same(use(child(slot, 1)).type()), true);
        assert.equal(program.type(target.type()).value().kind(), "UInt8");
    }
    assert.throws(() => use(item(0)).local());
    assert.throws(() => copy.declaration());
});

test("nested scopes shadow names only inside the block and preserve the exact inner exit", () => {
    const text = `function f(flag:boolean):boolean {
        let x=flag
        { const x='inner'; x; { const flag=x; flag; } }
        { const flag=x; {return flag;} }
        x=false
    }`;
    const program = check(text + good).program();
    const { use, item, child } = observe(program);
    const entry = program.entry(use(item(0)).entry()).value();
    const body = entry.body();
    const outer = child(body, 0);
    const first = child(body, 1);
    const last = child(body, 2);
    const exit = program.exits(entry.scope(), entry.context()).value().at(0);
    assert.equal(use(first).kind(), "Block");
    assert.equal(use(child(child(first, 1), 0)).local().same(child(first, 0)), true);
    assert.equal(use(child(child(child(first, 2), 0), 1)).local().same(child(first, 0)), true);
    assert.equal(use(child(child(last, 0), 1)).local().same(outer), true);
    assert.equal(exit.kind(), "Return");
    assert.equal(exit.source().same(child(child(last, 1), 0)), true);
    assert.equal(use(child(exit.source(), 0)).local().same(child(last, 0)), true);
    assert.equal(use(child(child(body, 3), 0)).local().same(outer), true);
});

test("local annotations are resolved by the same owner as signatures and guide literal and callable checks", () => {
    const text = `type Byte = uint8;
        function echo(value:Byte):Byte{return value;}
        function id<T>(thing:T):void { let empty:T; }
        function read():Byte{
            const call:(item:Byte)=>Byte=echo;
            const int32:Byte=253+1;
            return call(int32);
        }`;
    const program = check(text + good).program();
    const { item, child, use } = observe(program);
    const body = program.entry(use(item(3)).entry()).value().body();
    const invocation = use(child(child(body, 2), 0));
    const expression = use(child(child(body, 1), 2));
    assert.equal(invocation.kind(), "ValueCall");
    assert.equal(use(invocation.callee()).local().same(child(body, 0)), true);
    assert.equal(use(invocation.argumentAt(0)).local().same(child(body, 1)), true);
    assert.equal(use(child(child(body, 1), 1)).declaration().same(use(item(0)).declaration()), true);
    assert.equal(program.type(expression.type()).value().kind(), "UInt8");
    assert.equal(expression.type().same(invocation.type()), true);
    assert.equal(use(child(child(body, 0), 1)).type().same(invocation.callableType()), true);
});

test("the binder predeclares each whole block; invalid local access cannot select a shadowed name", () => {
    const cases = [
        ["const x=x;", "LOCAL01"],
        ["int32(3); const int32=1;", "LOCAL01"],
        ["let x=1;{ x;let x=true; }", "LOCAL01"],
        ["let x:boolean;x=x;", "LOCAL01"],
        ["let x:boolean; x;", "LOCAL01"],
        ["{let x=1;} x;", "BIND04"],
        ["x=1;let x:int32;", "LOCAL01"],
        ["const x=1; x=2;", "LOCAL02"],
        ["const x=main();", "LOCAL03"],
        ["let x:void;", "SIG05"],
        ["let x:bool;", "BIND02"],
        ["let x=true; x='wrong';", "BODY02"],
        ["let x:string=true;", "BODY02"],
        ["let x:uint8=256;", "NUM01"],
        ["const x=1; let x=2;", "BIND01"],
        ["let x;", "SYN03"],
        ["const x:boolean;", "SYN03"],
        ["const int32=1;int32(2);", "CALL01"],
        ["let value=new Item();const other=value;", "BODY04"],
        ["let Item=1;new Item();", "CALL05"],
    ] as const;
    for (const [body, code] of cases) {
        const result = check("class Item{}export function main():void{" + body + "}");
        assert.equal(result.kind(), Rejected, body);
        assert.equal(result.diagnostics().at(0).code(), code, body);
    }
    const repeated = check("function f(x:boolean):void{let x=true;}" + good).diagnostics().at(0);
    assert.equal(repeated.code(), "BIND01");
    assert.equal(repeated.related().count(), 1);
});

test("a declaration of storage with no inhabitants is not itself a nonreturning operation", () => {
    const noResult = check("function f():int32{let slot:never;}" + good);
    assert.equal(noResult.kind(), Rejected);
    assert.equal(noResult.diagnostics().at(0).code(), "BODY01");
    const result = check("function stop():never{return stop();}function f():int32{let slot=stop();}" + good);
    assert.equal(result.kind(), Accepted);
});

test("deep block checking uses bounded source frames and every consumed local node is paid for", () => {
    const depth = 4096;
    const text = "export function main():void{let x:uint16;" + "{".repeat(depth) + "x=7;" + "}".repeat(depth) + "x;}";
    const run = (frames: number, nodes: number) => check(text, new ProjectLimits(1, text.length, nodes, 100, frames, 1000000, 0xffff_ffff, evaluation));
    assert.equal(run(depth, 10000).kind(), Accepted);
    assert.equal(run(depth - 1, 10000).kind(), Limited);
    assert.equal(run(depth, depth + 1).kind(), Limited);
    const nested = text.replace("x=7;", "x=(7);");
    assert.equal(check(nested, new ProjectLimits(1, nested.length, 10000, 100, depth, 1000000, 0xffff_ffff, evaluation)).kind(), Limited);
});
