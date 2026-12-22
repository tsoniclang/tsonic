import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const box = "class Box{value:int32;constructor(value:int32){this.value=value;}}";
const pure = "class Pure{static keep():void{}}";
const mayFail = "function mayFail(n:int32):void{const next:int32=n/n;}";
const widening = "function widening(n:int32,input:int32|null,flag:boolean):void{let value=input;if(value===null)return;while(flag){if(value===null){const next:int32=n/n;}value=null;}}";

function accept(text: string): void {
    assert.equal(check(text + good).kind(), Accepted, text);
}

function reject(text: string, code: string): void {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), code, text);
}

test("loop widening rechecks failure assumptions while pure static callees need no hole restoration", () => {
    accept(box + pure + "function run(flag:boolean):void{let cell=new Box(1);while(flag){move(cell.value);Pure.keep();cell.value=1;}}");
    const text = box + pure + widening + "function run(n:int32,input:int32|null,flag:boolean):void{let cell=new Box(1);while(flag){move(cell.value);Pure.keep();widening(n,input,flag);cell.value=1;}}";
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), "MOVE02", text);
    assert.equal(outcome.diagnostics().at(0).span().start(), text.lastIndexOf("widening(n,input,flag)"));
});

test("conditional field transfer restores before may-fail work and rejects an open hole at the call", () => {
    accept(box + mayFail + "function run(flag:boolean,other:boolean,n:int32):void{let cell=new Box(1);while(flag){if(other){move(cell.value);cell.value=1;}mayFail(n);}}");
    reject(box + mayFail + "function run(flag:boolean,other:boolean,n:int32):void{let cell=new Box(1);while(flag){if(other){move(cell.value);mayFail(n);cell.value=1;}}}", "MOVE02");
});
