import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("generic callable slots use sibling anchors in either order, explicit arguments and written components", () => {
    const result = check(`
        function apply<T>(value:T, op:(arg:T)=>void):void{}
        function applyFirst<T>(op:(arg:T)=>void, value:T):void{}
        function only<T>(op:(arg:T)=>T):void{}
        function run(value:int8):void {
            apply(value, arg=>{});
            applyFirst(arg=>{}, value);
            apply<int8>(1, ((arg=>{})));
            apply(value, (arg:int8):void=>{});
            only((arg:int8)=>arg);
            only((arg):int8=>arg);
        }` + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { use, child, item } = observe(program);
    const body = program.entry(use(item(3)).entry()).value().body();
    for (const [slot, family, operand] of [[0,0,1], [1,1,0], [2,0,1], [3,0,1], [4,2,0], [5,2,0]] as const) {
        const call = use(child(child(body, slot), 0));
        assert.equal(call.kind(), "SourceCall");
        const entry = program.entry(call.entry()).value();
        assert.equal(entry.functionNode().same(item(family)), true);
        assert.equal(call.typeArgumentCount(), 1);
        assert.equal(program.type(call.typeArgument(0)).value().kind(), "Int8");
        assert.equal(entry.typeArgument(0).same(call.typeArgument(0)), true);
        assert.equal(call.callableType().same(entry.callableType()), true);
        const signature = program.type(entry.callableType()).value();
        const callback = signature.parameterType(operand);
        let arrow = call.argumentAt(operand);
        for (let group = 0; group < (slot === 2 ? 2 : 0); group += 1) {
            assert.equal(use(arrow).kind(), "Group");
            assert.equal(use(arrow).type().same(callback), true);
            arrow = child(arrow, 0);
        }
        assert.equal(use(arrow).kind(), "Closure");
        assert.equal(use(arrow).type().same(callback), true);
        const parameter = child(arrow, 0);
        assert.equal(use(parameter).kind(), "ArrowParameter");
        assert.equal(use(parameter).type().same(call.typeArgument(0)), true);
        assert.equal(use(child(parameter, 0)).local().same(parameter), true);
    }
});

test("a missing or contradictory equation cannot be solved by the arrow body or the caller's result", () => {
    for (const expression of ["factory(arg=>int8(1))", "apply(value, (arg:int32)=>arg)"]) {
        const result = check("function factory<T>(op:(arg:T)=>T):T{while(true){}}" +
            "function apply<T>(value:T,op:(arg:T)=>T):origins<T,value>{return op(value);}" +
            "function bad(value:int8):int8{return " + expression + ";}" + good);
        assert.equal(result.kind(), Rejected);
        assert.throws(() => result.program());
        assert.equal(result.diagnostics().at(0).code(), "CALL06", expression);
    }
});

test("a generic method applies both its actual receiver and its inferred input to a callback", () => {
    const result = check("class Box<T>{map<U>(value:U, op:(x:T,y:U)=>origins<U,y>):void{}}" +
        "function run(b:Box<boolean>,token:int8):void{b.map(token,(flag,arg)=>flag?arg:int8(2));}" + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, use, item } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const call = use(child(child(body, 0), 0));
    assert.equal(call.kind(), "MethodCall");
    const arrow = call.argumentAt(1);
    const signature = program.type(use(arrow).type()).value();
    assert.equal(program.type(signature.parameterType(0)).value().kind(), "Boolean");
    assert.equal(program.type(signature.parameterType(1)).value().kind(), "Int8");
    assert.equal(signature.parameterType(1).same(signature.resultType()), true);
});
