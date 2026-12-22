import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

function accepted(text: string): void {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted, text);
}

function refused(text: string, code: string): void {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), code, text);
}

const token = "class Token{}function pair(first:Token,second:Token):void{}" +
    "function run(flag:boolean,other:boolean):void{let left=new Token();let right=new Token();";

test("a read loan protects every possible conditional source until the enclosing call returns", () => {
    for (const side of ["left", "right"]) {
        const text = token + "pair(flag?left:right,move(" + side + "));}";
        const result = check(text + good);
        assert.equal(result.kind(), Rejected, side);
        assert.throws(() => result.program());
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), "ACCESS03");
        assert.equal(issue.span().start(), text.lastIndexOf(side));
        assert.equal(issue.related().at(0).span().start(), text.indexOf(side, text.indexOf("?")));
    }
    refused(token + "pair(flag?(other?left:right):right,move(left));}", "ACCESS03");
    refused(token + "pair(true?left:right,move(left));}", "ACCESS03");
    accepted(token + "pair(false?left:right,move(left));}");
    accepted(token + "const chosen=false;pair(chosen?left:right,move(left));}");
    accepted(token + "pair(flag?left:move(left),right);}");
    accepted(token + "pair(flag?move(left):left,right);}");
});

test("an alternative read does not conflict with evaluation of its sibling", () => {
    const calls = "function peek(value:int32):int32{return value;}" +
        "function touch(value:mut<int32>):int32{value+=1;return value;}";
    accepted(calls + "function run(flag:boolean,value:mut<int32>):int32{return peek(flag?value:touch(value));}");
});

test("owned copies and independent read temporaries release before later mutation", () => {
    const inputs = "function run(flag:boolean):void{let value=4;";
    const read = "function take(input:int32,writer:mut<int32>):void{}";
    const own = "function take(input:owned<int32>,writer:mut<int32>):void{}";
    const fresh = "function makeValue():int32{return 4;}";
    accepted(own + inputs + "take(flag?value:value,value);}");
    accepted(read + fresh + inputs + "take(flag?copy(value):makeValue(),value);}");
    refused(read + inputs + "take(flag?value:value,value);}", "ACCESS03");
});

test("a prior exclusive grant blocks only executed uses, even inside another call or a nonreturning arm", () => {
    for (const mode of ["int32", "owned<int32>"]) {
        const prefix = "function touch(slot:mut<int32>):int32{return slot;}" +
            "function spin(slot:int32):never{return spin(slot);}" +
            "function write(first:mut<int32>,second:" + mode + "):void{}" +
            "function run(flag:boolean):void{let value=1;write(value,";
        for (const expr of ["value", "copy(value)", "touch(value)", "spin(value)"]) {
            accepted(prefix + "false?" + expr + ":0);}");
            refused(prefix + "flag?" + expr + ":0);}", "ACCESS03");
        }
    }
});

test("an inactive call still checks its own aliases without borrowing an unchosen child", () => {
    const prefix = "function alias(writer:mut<int32>,input:int32):boolean{return true;}" +
        "function run():boolean{let first=1;let second=2;return true||alias(first,";
    accepted(prefix + "false?first:second);}");
    refused(prefix + "true?first:second);}", "ACCESS03");
    refused(prefix + "first);}", "ACCESS03");
});

test("a read coalesce retains both possible local sources against fallback mutation", () => {
    refused("function pair(first:int32,second:mut<int32>):void{}" +
        "function choose(initialValue:int32|null):void{let input:int32|null=initialValue;let fallbackValue:int32=1;" +
        "pair(input??fallbackValue,fallbackValue);}", "ACCESS03");
});

test("a read coalesce retains its local input against whole-slot mutation", () => {
    refused("function pair(first:int32,second:mut<int32|null>):void{}" +
        "function choose(initialValue:int32|null):void{let input:int32|null=initialValue;let fallbackValue:int32=1;" +
        "pair(input??fallbackValue,input);}", "ACCESS03");
});

test("a coalesce tests an absent conditional leaf without retaining it through the call", () => {
    const support = "function pair(first:int32,second:mut<int32|null>):void{}" +
        "function run(flag:boolean,input:owned<int32|null>,other:int32):void{";
    const call = "pair((flag?input:other)??0,input);}";
    accepted(support + "if(input===null)" + call);
    refused(support + call, "ACCESS03");
    refused("function write(first:mut<int32|null>,second:int32):void{}" +
        "function run(flag:boolean,input:owned<int32|null>,other:int32):void{" +
        "if(input===null)write(input,(flag?input:other)??0);}", "ACCESS03");
});

test("a read coalesce of known absence retains the fallback against mutation", () => {
    refused("function pair(first:int32,second:mut<int32>):void{}" +
        "function choose():void{let fallbackValue:int32=1;" +
        "pair(null??fallbackValue,fallbackValue);}", "ACCESS03");
});

test("a read coalesce of narrowed presence skips the fallback", () => {
    accepted("function pair(first:int32,second:mut<int32>):void{}" +
        "function choose(initialValue:int32|null):void{let input:int32|null=initialValue;let fallbackValue:int32=1;" +
        "if(input!==null){pair(input??fallbackValue,fallbackValue);}}");
});
