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

test("while repetition rejects a moved value read again and after break, but accepts restoration before continue", () => {
    const carried = "function carried(flag:boolean):void{let value:int32=1;while(flag){const seen:int32=value;move(value);}}";
    reject(carried, "LOCAL01");
    const restored = "function restored(flag:boolean):void{let value:int32=1;while(true){move(value);if(flag){value=1;continue;}break;}}";
    accept(restored);
    const broken = "function broken():int32{let value:int32=1;while(true){move(value);break;}return value;}";
    reject(broken, "LOCAL01");
});

test("for repetition rejects a moved value read again, accepts step restoration and per-iteration redeclaration", () => {
    const carried = "function carried(flag:boolean):void{let value:int32=1;for(;flag;){const seen:int32=value;move(value);}}";
    reject(carried, "LOCAL01");
    const restored = "function restored(flag:boolean):void{let value:int32=1;for(;flag;value=1){move(value);}}";
    accept(restored);
    const fresh = "function fresh(flag:boolean):void{for(;flag;){let value:int32=1;move(value);}}";
    accept(fresh);
});
