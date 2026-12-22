import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, evaluation, good } from "../fixtures/consumer.ts";

const packet = "class Packet { value:int32; constructor(){this.value=1;} }";
const entry = "function run(input:int32):void{let item=new Packet();const before=move(item.value);";

function accepted(body: string, call: string): void {
    const text = packet + body + entry + call + ";item.value=before;}" + good;
    assert.equal(check(text).kind(), Accepted, text);
}

function refused(body: string, call: string): void {
    const text = packet + body + entry + call + ";item.value=before;}" + good;
    const result = check(text);
    assert.equal(result.kind(), Rejected, text);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), "MOVE02", text);
    assert.equal(issue.span().start(), text.lastIndexOf(call), text);
}

test("recursive calls inspect only the selected bodies and propagate real faults", () => {
    accepted("function keep():void{}", "keep()");
    accepted("function spin():never{return spin();}", "spin()");
    refused("function down(value:int32):int32{return value===0?1/value:down(value-1);}", "down(input)");
    const left = "function left(value:int32):int32{return right(value);}";
    refused(left + "function right(value:int32):int32{return value>0?checked(value+1):left(1);}", "left(input)");
    accepted(left + "function right(value:int32):int32{return value>0?value+1:left(1);}", "left(input)");
    refused("function spin(value:int32):never{1/value;return spin(value);}", "spin(input)");
    const alternate = "function keep(value:int32):int32{return 1/value;}function keep(value:boolean):void{}";
    accepted(alternate, "keep(false)");
    refused(alternate, "keep(input)");
});

test("dead branches, explicit compile-time evaluation and earlier divergence are not runtime failures", () => {
    const hidden = "function hidden(value:int32):int32{return 10/value;}";
    accepted(hidden + "function quiet():void{if(false){hidden(0);}}", "quiet()");
    accepted(hidden + "function quiet():void{if(true)return;hidden(0);}", "quiet()");
    accepted(hidden + "function quiet():void{const known=comptime(hidden(1));}", "quiet()");
    accepted(hidden + "function spin():never{return spin();}function quiet():void{hidden(spin());}", "quiet()");
});

test("immutable aliases preserve exact callees; unknown callbacks have no safety promise", () => {
    const alias = "function run(input:int32):void{let item=new Packet();move(item.value);" +
        "const source=selected;const invoke=move(source);invoke(input);item.value=1;}";
    const pure = "function selected(input:int32):int32{return input;}";
    assert.equal(check(packet + pure + alias + good).kind(), Accepted);
    const unknown = "function run(invoke:(input:int32)=>int32,input:int32):void{let item=new Packet();" +
        "move(item.value);invoke(input);item.value=1;}";
    for (const body of [unknown, pure.replace("return input", "return 1/input") + alias]) {
        const text = packet + body + good;
        const outcome = check(text);
        assert.equal(outcome.kind(), Rejected);
        const issue = outcome.diagnostics().at(0);
        assert.equal(issue.code(), "MOVE02");
        assert.equal(issue.span().start(), text.indexOf("invoke(input)"));
    }
});

test("restoration through a nonfailing callee retains every prior work cut", () => {
    const text = "class Box{value:int32;constructor(){this.value=1;}}" +
        "function keep(n:int32):int32{return checked(n/2);}" +
        "function run(n:int32):int32{let cell=new Box();const was=move(cell.value);cell.value=keep(n);return was;}" + good;
    const attempt = (work: number) => check(text, new ProjectLimits(1, text.length, 300, 100, 100, work, 100, evaluation));
    assert.equal(attempt(285).kind(), Accepted);
    for (let work = 0; work < 285; work += 1) {
        const result = attempt(work);
        assert.equal(result.kind(), Limited, String(work));
        assert.equal(result.limit().dimension(), "work");
        assert.equal(result.limit().ceiling(), work);
        assert.throws(() => result.program());
    }
});

test("methods and operator providers follow the actual selected declaration", () => {
    const method = "class Source{get(value:int32):int32{return 1/value;}}";
    const operator = "class Source{static [operators.add](left:Source,right:int32):int32{return 1/right;}}";
    refused(method, "new Source().get(input)");
    accepted(method.replace("1/value", "1+value"), "new Source().get(input)");
    refused(operator, "new Source()+input");
    accepted(operator.replace("1/right", "1+right"), "new Source()+input");
});

test("constructor failure is attributed to its selected construction", () => {
    refused("class Risk{constructor(value:int32){10/value;}}", "new Risk(input)");
    accepted("class Safe{constructor(value:int32){value+1;}}", "new Safe(input)");
});
