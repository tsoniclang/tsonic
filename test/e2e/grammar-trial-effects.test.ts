import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, observe } from "../fixtures/consumer.ts";

const mutable = "function choose(op:(item:mut<int32>)=>void,mode:int32):void{}";
const read = "function choose(op:(item:int32)=>void,enabled:boolean):void{}";

test("a sibling operand selects the callback grant in either declaration order", () => {
    for (const declarations of [mutable + read, read + mutable]) {
        const result = check(declarations + "export function main():void{choose(item=>{item=int32(2);},int32(1));}");
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { child, use } = observe(program);
        const body = program.entry(program.root().entry()).value().body();
        const arrow = use(child(child(body, 0), 0)).argumentAt(0);
        assert.equal(program.type(use(arrow).type()).value().parameterAccess(0), "MutArgument");
        const write = child(child(child(child(arrow, 1), 0), 0), 0);
        assert.equal(use(write).kind(), "LocalPlace");
        assert.equal(use(write).local().same(child(arrow, 0)), true);
    }
});

test("a selected read callback has no permission to write", () => {
    for (const declarations of [mutable + read, read + mutable]) {
        const source = declarations + "export function main():void{choose(item=>{item=int32(2);},true);}";
        const result = check(source);
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().count(), 1);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), "ACCESS01");
        assert.equal(issue.span().start(), source.indexOf("item=int32"));
    }
});

test("ability to mutate does not break a tie, but a written signature mode is a type constraint", () => {
    const exclusive = "function run(op:(item:mut<int32>)=>void):void{}";
    const borrowed = "function run(op:(item:int32)=>void):void{}";
    for (const declarations of [exclusive + borrowed, borrowed + exclusive]) {
        const prefix = declarations + "export function main():void{run(";
        const tie = check(prefix + "item=>{item=int32(1);});}");
        assert.equal(tie.kind(), Rejected);
        assert.equal(tie.diagnostics().count(), 1);
        assert.equal(tie.diagnostics().at(0).code(), "CALL04");
        assert.equal(check(prefix + "(item:mut<int32>)=>{item=int32(1);});}").kind(), Accepted);
        const wrong = check(prefix + "(item:int32)=>{item=int32(1);});}");
        assert.equal(wrong.kind(), Rejected);
        assert.equal(wrong.diagnostics().at(0).code(), "ACCESS01");
    }
});

test("only the real winner checks move, initialization, captured types and permissions", () => {
    const family = "function run(op:(x:boolean)=>boolean):void{}function run(op:(x:int32)=>int32):void{}";
    for (const [body, code] of [
        ["move(x);return x+int32(1);", "MOVE01"],
        ["let missing:int32;return x+missing;", "LOCAL01"],
        ["const value=x;value=x;return x+int32(1);", "LOCAL02"],
        ["fixed=x;return x;", "LOCAL02"],
    ] as const) {
        const result = check("const fixed:int32=2;" + family + "function probe(outer:int32):void{run(x=>{" +
            body + "});}export function main():void{}");
        assert.equal(result.kind(), Rejected, body);
        assert.equal(result.diagnostics().at(0).code(), code, body);
    }
    for (const body of ["const nested:()=>int32=()=>x;return x;", "return outer+x;"]) {
        const result = check("const fixed:int32=2;" + family + "function probe(outer:int32):void{run(x=>{" +
            body + "});}export function main():void{}");
        assert.equal(result.kind(), Accepted, body);
        const program = result.program();
        const { item, child, use } = observe(program);
        const block = program.entry(use(item(3)).entry()).value().body();
        const call = use(child(child(block, 0), 0));
        assert.equal(call.entry().same(use(item(2)).entry()), true);
        const outer = call.argumentAt(0);
        if (body.startsWith("const")) {
            const nested = child(child(child(outer, 1), 0), 2);
            assert.equal(use(outer).captureCount(), 0);
            assert.equal(use(nested).captureRoot(0).same(child(outer, 0)), true);
        } else {
            assert.equal(use(outer).captureRoot(0).same(child(item(3), 1)), true);
        }
    }
});

test("a field's declared type survives the trial even when writing it is forbidden", () => {
    const text = "class Left{readonly field:int32;constructor(){this.field=1;}}" +
        "class Right{field:boolean;constructor(){this.field=false;}}" +
        "function choose(op:(x:Left)=>void):void{}function choose(op:(x:Right)=>void):void{}" +
        "export function main():void{choose(obj=>{obj.field=int32(2);});}";
    const result = check(text);
    assert.equal(result.kind(), Rejected);
    assert.equal(result.diagnostics().count(), 1);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), "FIELD06");
    assert.equal(issue.span().start(), text.indexOf("obj.field"));
});
