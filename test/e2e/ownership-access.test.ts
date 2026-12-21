import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "@tsonic/host";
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
