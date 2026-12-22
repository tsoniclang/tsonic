import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const item = "class Item{left:int32;right:int32;readonly fixed:int32;constructor(left:int32,right:int32,fixed:int32){this.left=left;this.right=right;this.fixed=fixed;}}";

test("moving a field requires a mutable owned root and writable field", () => {
    const constRoot = check(item + "export function main():void{const value=new Item(1,2,3);move(value.left);}");
    assert.equal(constRoot.kind(), Rejected);
    assert.equal(constRoot.diagnostics().at(0).code(), "MOVE01");
    const mutableParameter = check(item + "function use(value:mut<Item>):void{move(value.left);}" + good);
    assert.equal(mutableParameter.kind(), Rejected);
    assert.equal(mutableParameter.diagnostics().at(0).code(), "MOVE01");
    const readParameter = check(item + "function read(value:Item):void{move(value.left);}" + good);
    assert.equal(readParameter.kind(), Rejected);
    assert.equal(readParameter.diagnostics().at(0).code(), "MOVE01");
    const readonlyField = check(item + "export function main():void{let value=new Item(1,2,3);move(value.fixed);}");
    assert.equal(readonlyField.kind(), Rejected);
    assert.equal(readonlyField.diagnostics().at(0).code(), "MOVE01");
    const sibling = check(item + "export function main():void{let value=new Item(1,2,3);move(value.left);value.right=3;value.left=1;}");
    assert.equal(sibling.kind(), Accepted);
});

test("field moves preserve independent sibling reads and reject same or ancestor grants", () => {
    const pair = "function pair(left:int32,right:int32):void{}";
    const grant = "function grant(value:mut<Item>,other:int32):void{}";
    const ancestor = check(item + grant + "export function main():void{let value=new Item(1,2,3);grant(value,move(value.left));}");
    assert.equal(ancestor.kind(), Rejected);
    assert.equal(ancestor.diagnostics().at(0).code(), "ACCESS03");
    const repeated = check(item + pair + "export function main():void{let value=new Item(1,2,3);pair(value.left,move(value.left));}");
    assert.equal(repeated.kind(), Rejected);
    assert.equal(repeated.diagnostics().at(0).code(), "ACCESS03");
    const restored = check(item + pair + "export function main():void{let value=new Item(1,2,3);pair(value.left,move(value.right));value.right=3;}");
    assert.equal(restored.kind(), Accepted);
});
