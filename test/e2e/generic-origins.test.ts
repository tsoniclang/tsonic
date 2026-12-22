import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "@tsonic/host";
import { check, good, observe } from "../fixtures/consumer.ts";

test("method and operator inference use the same specialized callable as a scalar function", () => {
    const text = `
        class Box<T>{
            run<U>(x:U, op:(arg:U)=>U):void{}
            static [operators.add]<A>(b:Box<A>,op:(arg:A)=>A):int8{return 1;}
        }
        function identity(x:int8):int8{return x;}
        function use(box:Box<int8>,x:int8):void{
            box.run(x,identity);
            box+identity;
        }`;
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { use, child, item } = observe(program);
    const body = program.entry(use(item(2)).entry()).value().body();
    const signature = use(item(1)).callableType();
    for (const slot of [0, 1]) {
        const call = use(child(child(body, slot), 0));
        const selected = program.entry(call.entry()).value();
        const parameter = program.type(selected.callableType()).value().parameterType(1);
        assert.ok(parameter.same(signature));
    }
});

test("two eligible roots require a named provider even when a later use chooses a scalar", () => {
    const text = "function choose<T>(x:T,y:T):T{while(true){}}";
    const result = check(text + good);
    assert.equal(result.kind(), Rejected);
    assert.equal(result.diagnostics().at(0).code(), "ORIGIN01");
    assert.equal(check(text.replace("):T", "):origins<T,x>") + good).kind(), Accepted);
});

test("two union arms keep distinct loan providers in both orders", () => {
    const a = "((x:T,y:T)=>borrow<T,x>)";
    const b = "((x:T,y:T)=>borrow<T,y>)";
    for (const union of [a + "|" + b, b + "|" + a]) {
        const text = "function accept<T>(fn:" + union + "):void{}" +
            "function first(x:int8,y:int8):borrow<int8,x>{return x;}" +
            "function run():void{accept(first);}";
        const result = check(text + good);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { use, child, item } = observe(program);
        const body = program.entry(use(item(2)).entry()).value().body();
        const call = use(child(child(body, 0), 0));
        const selected = program.type(use(call.argumentAt(0)).type()).value();
        assert.equal(selected.originCount(), 1);
        assert.equal(selected.originParameter(0), 0);
    }
});

test("a generic forwarder cannot return a view or a closure backed by a local", () => {
    const view = "class View{value:borrow<int8,x>;constructor(x:int8){this.value=x;}}";
    const pass = "function pass<T>(x:owned<T>):T{return move(x);}";
    for (const [type, value] of [["View", "new View(local)"], ["()=>int8", "():int8=>local"]] as const) {
        const text = view + pass + "function leak(x:int8):" + type +
            "{let local:int8=2;const held=" + value + ";return pass(move(held));}";
        const result = check(text + good);
        assert.equal(result.kind(), Rejected, text);
        assert.equal(result.diagnostics().at(0).code(), "ORIGIN02", text);
    }
});
