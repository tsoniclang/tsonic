import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const pair = "class Pair {left:int32;right:int32;constructor(){this.left=1;this.right=2;}}";

test("partial move keeps sibling readable and refill restores whole transfer", () => {
    const body = "function build():Pair {let local=new Pair();const old=move(local.left);" +
        "const other=local.right+old;local.left=other;return move(local);}";
    const result = check(pair + body + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const view = observe(program);
    const { item, use, child } = view;
    const block = program.entry(use(item(1)).entry()).value().body();
    const moved = use(child(child(block, 1), 1));
    assert.equal(moved.kind(), "ExplicitMove");
    const operand = use(moved.argumentAt(0));
    assert.equal(operand.kind(), "FieldRead");
    assert.equal(program.declaration(operand.declaration()).value().name(), "left");
    const refill = use(child(child(block, 3), 0));
    assert.equal(refill.kind(), "InitializeField");
    assert.equal(refill.declaration().same(operand.declaration()), true);
    const sibling = use(child(child(child(block, 2), 1), 0));
    assert.equal(sibling.kind(), "FieldRead");
    assert.equal(program.declaration(sibling.declaration()).value().name(), "right");
});

test("hole read, whole transfer and whole read report MOVE02", () => {
    const prefix = "let local=new Pair();const old=move(local.left);";
    const inspect = "function inspect(value:Pair):int32 {return value.right;}";
    const start = pair + inspect + "function build():void {" + prefix;
    for (const use of ["local.left", "move(local)", "inspect(local)"]) {
        const text = start + use + ";local.left=old;}" + good;
        const result = check(text);
        assert.equal(result.kind(), Rejected, use);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), "MOVE02", use);
        assert.equal(issue.span().start(), text.indexOf("local", start.length));
    }
});

test("a narrowed direct field can be removed whole, not through a narrowed container", () => {
    const leaf = "class Cell{field:int32|null;constructor(){this.field=1;}}";
    const body = "function run():void{let cell=new Cell();if(cell.field!==null){const n:int32=move(cell.field);cell.field=n;}}";
    assert.equal(check(leaf + body + good).kind(), Accepted);
    const owner = "class Box{cell:Cell|null;constructor(){this.cell=new Cell();}}";
    const nested = "function run():void{let box=new Box();if(box.cell!==null){move(box.cell.field);}}";
    const rejected = check(leaf + owner + nested + good);
    assert.equal(rejected.kind(), Rejected);
    assert.equal(rejected.diagnostics().at(0).code(), "MOVE01");
});
