import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const pair = "function pair(left:int32,right:int32):void{}";

test("read grants reject a moved owner but admit a copied temporary", () => {
    assert.equal(check(pair + good).kind(), Accepted);
    const overlap = check(pair + "export function main():void{let value:int32=1;pair(value,move(value));}");
    assert.equal(overlap.kind(), Rejected);
    assert.equal(overlap.diagnostics().at(0).code(), "ACCESS03");
    const copied = check(pair + "export function main():void{let value:int32=1;pair(copy(value),move(value));}");
    assert.equal(copied.kind(), Accepted);
});

test("skipped transfers never acquire a grant, and a stopped call reads no later operand", () => {
    const grant = "function write(left:mut<int32>,right:int32):void{}";
    const body = "function read():void{let value=1;write(value,false?move(value):0);value+=1;}";
    assert.equal(check(grant + body + good).kind(), Accepted);
    const conflict = check(grant + body.replace("false", "true") + good);
    assert.equal(conflict.kind(), Rejected);
    assert.equal(conflict.diagnostics().at(0).code(), "ACCESS03");
    const diverges = "function spin():never{return spin();}";
    const skipped = "function run():void{const value=1;move(value);pair(spin(),value);}";
    assert.equal(check(pair + diverges + skipped + good).kind(), Accepted);
    const reached = check(pair + diverges + skipped.replace("spin()", "1") + good);
    assert.equal(reached.kind(), Rejected);
    assert.equal(reached.diagnostics().at(0).code(), "LOCAL01");
});

test("a field loan overlaps moving its whole noncopyable owner", () => {
    const owner = "class Owner{value:int32;constructor(value:int32){this.value=value;}}";
    const grant = "function pair(value:mut<int32>,owner:Owner):void{}";
    const overlap = check(owner + grant + "export function main():void{let owner=new Owner(1);pair(owner.value,owner);}");
    assert.equal(overlap.kind(), Rejected);
    assert.equal(overlap.diagnostics().at(0).code(), "ACCESS03");
    const moved = check(owner + grant + "export function main():void{let owner=new Owner(1);pair(owner.value,move(owner));}");
    assert.equal(moved.kind(), Rejected);
    assert.equal(moved.diagnostics().at(0).code(), "ACCESS03");
});
