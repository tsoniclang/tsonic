import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, observe } from "../fixtures/consumer.ts";

test("a grouped comma alone cannot introduce an arrow parameter list", () => {
    for (const call of ["consume((left,right))", "consume((true,false))"]) {
        const text = "export function main():void{" + call + ";}";
        const result = check(text);
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().count(), 1);
        const issue = result.diagnostics().at(0);
        const comma = text.indexOf(",");
        assert.deepEqual([issue.code(), issue.expected(), issue.actual(), issue.span().start(), issue.span().end()],
            ["SYN03", "RParen", "Comma", comma, comma + 1]);
    }
    const text = `function consume(callback:(left:int32,right:boolean)=>int32):void{}
        export function main():void{ consume((left, right:boolean,) => left); }`;
    const result = check(text);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { unit, use, child } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    const arrow = use(child(child(body, 0), 0)).argumentAt(0);
    const node = unit.node(arrow).value();
    assert.equal(text.slice(node.span().start(), node.span().end()), "(left, right:boolean,) => left");
    assert.equal(unit.node(child(arrow, 0)).value().children().count(), 1);
    assert.equal(unit.node(child(arrow, 1)).value().children().count(), 2);
    assert.equal(use(arrow).kind(), "Closure");
});

test("the colon after a grouped callable belongs to the conditional, not the other arrow", () => {
    const text = `function accept(callback:(value:int32)=>int32):void{}
        function pick(flag:boolean,first:(value:int32)=>int32):void {
            accept(flag ? (first) : other => other);
        }
        export function main():void{}`;
    const result = check(text);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { unit, use, item, child } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const conditional = use(child(child(body, 0), 0)).argumentAt(0);
    assert.equal(use(conditional).kind(), "Conditional");
    for (const [slot, spelling, role] of [[1, "(first)", "Group"], [2, "other => other", "Closure"]] as const) {
        const arm = child(conditional, slot);
        const span = unit.node(arm).value().span();
        assert.equal(text.slice(span.start(), span.end()), spelling);
        assert.equal(use(arm).kind(), role);
        assert.equal(use(arm).type().same(use(conditional).type()), true);
    }
});
