import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check } from "../fixtures/consumer.ts";

const leaf = "class Leaf{value:int32;other:int32;readonly fixed:int32;constructor(value:int32,other:int32,fixed:int32){this.value=value;this.other=other;this.fixed=fixed;}peek():int32{return this.value;}}";
const root = "class Root{left:Leaf;right:Leaf;readonly frozen:Leaf;constructor(){this.left=new Leaf(1,2,3);this.right=new Leaf(4,5,6);this.frozen=new Leaf(7,8,9);}}";
const whole = "function readRoot(value:Root):void{}";
const make = "let value=new Root();";

test("nested mutable fields keep disjoint siblings live and restore whole use", () => {
    const source = leaf + root + whole + "export function main():void{" + make +
        "move(value.left.value);move(value.right.value);" +
        "value.left.other=7;value.right.other=8;" +
        "const leftOther=value.left.other;const rightOther=value.right.other;" +
        "value.left.value=9;value.right.value=10;readRoot(value);}";
    const result = check(source);
    assert.equal(result.kind(), Accepted);
});

test("nested field holes reject ancestor overlap and readonly transfer", () => {
    const base = leaf + root + whole + "function read(value:Leaf):void{}";
    const parent = check(base + "export function main():void{" + make +
        "move(value.left.value);value.left=new Leaf(1,2,3);value.left.value=4;}");
    assert.equal(parent.kind(), Rejected);
    assert.equal(parent.diagnostics().at(0).code(), "MOVE02");
    const ancestor = check(base + "export function main():void{" + make +
        "move(value.left.value);read(value.left);value.left.value=4;}");
    assert.equal(ancestor.kind(), Rejected);
    assert.equal(ancestor.diagnostics().at(0).code(), "MOVE02");
    const method = check(base + "export function main():void{" + make +
        "move(value.left.value);value.left.peek();value.left.value=4;}");
    assert.equal(method.kind(), Rejected);
    assert.equal(method.diagnostics().at(0).code(), "MOVE02");
    const readonly = check(base + "export function main():void{" + make +
        "move(value.frozen.value);}");
    assert.equal(readonly.kind(), Rejected);
    assert.equal(readonly.diagnostics().at(0).code(), "MOVE01");
});
