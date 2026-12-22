import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("move assignment reinstalls and the next plain assignment replaces", () => {
    const result = check("export function main():void{let value:int32;value=5;value=move(value);value=7;}");
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, use } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    const assignment = (index: number) => use(child(child(body, index), 0));
    assert.equal(assignment(1).kind(), "InitializeLocal");
    assert.equal(assignment(2).kind(), "InitializeLocal");
    assert.equal(assignment(3).kind(), "ReplaceLocal");
});

test("move rejects reads and aliasing but conditional exits avoid joining", () => {
    const read = check("export function main():void{let value:int32=1;move(value);value+=1;}");
    assert.equal(read.kind(), Rejected);
    assert.equal(read.diagnostics().at(0).code(), "LOCAL01");
    const conflict = check("export function main():void{let value:int32=1;value+=move(value);}");
    assert.equal(conflict.kind(), Rejected);
    assert.equal(conflict.diagnostics().at(0).code(), "ACCESS03");
    const conditional = check("function restore(flag:boolean):void{let value:int32=1;if(flag)move(value);else return;value=2;}" + good);
    assert.equal(conditional.kind(), Accepted);
    const program = conditional.program();
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(0)).entry()).value().body();
    assert.equal(use(child(child(body, 2), 0)).kind(), "InitializeLocal");
});
