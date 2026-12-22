import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const inner = "class Inner{value:int32;other:int32;constructor(value:int32,other:int32){this.value=value;this.other=other;}}";
const item = inner + "class Item{value:int32;other:int32;inner:Inner;constructor(value:int32,other:int32){this.value=value;this.other=other;this.inner=new Inner(value,other);}}";
const pair = "function pair(first:int32,second:int32):void{}";

function refused(text: string, code: string): void {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), code, text);
}

function accepted(text: string) {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted, text);
    return outcome.program();
}

test("projected conditional reads retain every selected leaf and conflict with a moved field", () => {
    refused(item + pair +
        "function use(flag:boolean):void{let left=new Item(1,2);let right=new Item(3,4);" +
        "pair((flag?left:right).value,move(left.value));left.value=1;}", "ACCESS03");
    refused(item + pair +
        "function use(flag:boolean):void{let left=new Item(1,2);let right=new Item(3,4);" +
        "pair((flag?left:right).inner.value,move(left.inner.value));left.inner.value=1;}", "ACCESS03");
});

test("projected conditional reads do not conflict with disjoint sibling fields", () => {
    accepted(item + pair +
        "function use(flag:boolean):void{let left=new Item(1,2);let right=new Item(3,4);" +
        "pair((flag?left:right).value,move(left.other));left.other=2;}");
    accepted(item + pair +
        "function use(flag:boolean):void{let left=new Item(1,2);let right=new Item(3,4);" +
        "pair((flag?left:right).inner.value,move(left.inner.other));left.inner.other=2;}");
});

test("coalesced receivers retain a possible fallback projection, not its siblings or the absent branch", () => {
    const prefix = item + "function take(input:int32,writer:mut<int32>):void{}" +
        "function run(value:owned<Item|null>,fallback:owned<Item>):void{";
    const overlap = "take((value??fallback).value,fallback.value);}";
    refused(prefix + overlap, "ACCESS03");
    refused(prefix + "if(value===null)" + overlap, "ACCESS03");
    accepted(prefix + "if(value!==null)" + overlap);
    accepted(prefix + "take((value??fallback).value,fallback.other);}");
});

test("owned conditional field projection copies the field, not the noncopyable receiver", () => {
    const program = accepted(item + "function accept(value:owned<int32>):void{}" +
        "function use(flag:boolean):void{let left=new Item(1,2);let right=new Item(3,4);" +
        "accept((flag?left:right).value);}");
    const reader = observe(program);
    const entry = program.entry(reader.use(reader.item(3)).entry()).value();
    const statement = reader.child(entry.body(), 2);
    const call = reader.child(statement, 0);
    const argument = reader.use(call).argumentAt(0);
    assert.equal(reader.use(argument).kind(), "FieldCopy");
    const choice = reader.child(reader.child(argument, 0), 0);
    assert.equal(reader.use(choice).kind(), "Conditional");
    assert.equal(reader.use(reader.child(choice, 1)).kind(), "LocalRead");
    assert.equal(reader.use(reader.child(choice, 2)).kind(), "LocalRead");
});
