import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

function accept(text: string): void {
    assert.equal(check(text + good).kind(), Accepted, text);
}

function reject(text: string, code: string): void {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), code, text);
}

test("body-local field owners reject break and continue after partial transfer", () => {
    const box = "class Box{value:int32;constructor(value:int32){this.value=value;}}";
    reject(box + "function broken(flag:boolean):void{while(flag){let cell=new Box(1);move(cell.value);break;}}", "MOVE02");
    reject(box + "function continued():void{let again:boolean=true;while(again){let cell=new Box(1);move(cell.value);again=false;continue;}}", "MOVE02");
});

test("outer and for-initializer field owners restore before break reuse and step", () => {
    const box = "class Box{value:int32;constructor(value:int32){this.value=value;}}";
    accept(box + "function restored(flag:boolean):void{let cell=new Box(1);while(flag){move(cell.value);break;}cell.value=1;const seen:int32=cell.value;}");
    reject(box + "function reused(limit:int32):void{let cell=new Box(1);let rounds:int32=limit;while(rounds>0){const seen:int32=cell.value;move(cell.value);rounds-=1;}}", "MOVE02");
    accept(box + "function stepped(limit:int32):void{let cell=new Box(1);let rounds:int32=limit;for(;rounds>0;cell.value=1){move(cell.value);rounds-=1;}}");
    accept(box + "function initialized(limit:int32):void{let rounds:int32=limit;for(let cell=new Box(1);rounds>0;cell.value=1){move(cell.value);rounds-=1;}}");
    reject(box + "function abandoned(limit:int32):void{let rounds:int32=limit;for(let cell=new Box(1);rounds>0;){move(cell.value);break;}}", "MOVE02");
});
