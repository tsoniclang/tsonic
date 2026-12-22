import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const box = "class Box<T>{}";
const abrupt = "function fail():never{while(true){}}";

function refuse(text: string, code: string) {
    const answer = check(text + good);
    assert.equal(answer.kind(), Rejected, text);
    assert.throws(() => answer.program());
    assert.equal(answer.diagnostics().count(), 1);
    assert.equal(answer.diagnostics().at(0).code(), code);
}

test("a value containing never supplies an exact equation, unlike an abrupt operand", () => {
    const result = check(box + abrupt +
        "function accept<T>(item:Box<T>):void{}" +
        "function receive<T>(item:()=>T):void{}" +
        "function apply<F extends typefn<1>,T>(item:F<T>):void{}" +
        "function run():void{const item=new Box<never>();" +
        "accept(item);accept<never>(item);receive(fail);receive<never>(fail);apply<Box>(item);apply<Box,never>(item);}" + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(5)).entry()).value().body();
    const call = (index: number) => use(child(child(body, index), 0));
    const bottom = program.type(use(child(body, 0)).type()).value().typeArgument(0);
    assert.equal(program.type(bottom).value().kind(), "Never");
    for (const index of [1, 3, 5]) {
        const inferred = call(index);
        const entry = program.entry(inferred.entry()).value();
        const slot = index === 5 ? 1 : 0;
        assert.equal(inferred.entry().same(call(index + 1).entry()), true);
        assert.equal(inferred.typeArgument(slot).same(bottom), true);
        assert.equal(entry.typeArgument(slot).same(bottom), true);
    }
    refuse(abrupt + "function accept<T>(item:T):void{}function run():void{accept(fail());}", "CALL06");
});

test("nested never neither yields to another equation nor eliminates a tied generic", () => {
    const same = box + "function same<T>(first:Box<T>,second:Box<T>):void{}";
    for (const args of ["left,right", "right,left"]) {
        refuse(same + "function run(left:Box<never>,right:Box<boolean>):void{same(" + args + ");}", "CALL06");
    }
    const generic = "function choose<T>(value:Box<T>):void{}";
    const concrete = "function choose(value:Box<never>):void{}";
    for (const family of [generic + concrete, concrete + generic]) {
        refuse(box + family + "function run():void{choose(new Box<never>());}", "CALL04");
    }
});
