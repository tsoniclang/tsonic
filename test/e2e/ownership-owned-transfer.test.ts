import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("a generic owned relay transfers moved and fresh noncopyable owners", () => {
    const relaySource = `class Ticket{}
        function relay<T>(value:owned<T>):T{return move(value);}
        export function main():void{
            relay<Ticket>(new Ticket());
            const item=new Ticket();
            relay<Ticket>(move(item));
        }`;
    const outcome = check(relaySource);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { child, use } = observe(program);
    const main = program.entry(program.root().entry()).value();
    const freshCall = use(child(child(main.body(), 0), 0));
    const movedCall = use(child(child(main.body(), 2), 0));
    for (const call of [freshCall, movedCall]) {
        assert.equal(call.argumentAccess(0), "OwnedArgument");
        const signature = program.type(call.callableType()).value();
        assert.equal(signature.parameterAccess(0), "OwnedArgument");
        assert.equal(program.type(call.typeArgument(0)).value().kind(), "Nominal");
        assert.equal(signature.parameterType(0).same(call.typeArgument(0)), true);
        const relayEntry = program.entry(call.entry()).value();
        assert.equal(relayEntry.typeArgument(0).same(call.typeArgument(0)), true);
        assert.equal(relayEntry.resultType().same(signature.parameterType(0)), true);
    }
    assert.equal(program.type(use(freshCall.argumentAt(0)).type()).value().kind(), "Nominal");
    assert.equal(program.type(use(movedCall.argumentAt(0)).type()).value().kind(), "Nominal");
    const movedActual = use(movedCall.argumentAt(0));
    assert.equal(movedActual.kind(), "ExplicitMove");
    assert.equal(movedActual.argumentAccess(0), "MoveArgument");
    assert.ok(movedActual.core());
    const relayEntry = program.entry(freshCall.entry()).value();
    const relayReturn = child(child(relayEntry.body(), 0), 0);
    const relayed = program.use(relayReturn, relayEntry.context()).value();
    assert.equal(relayed.kind(), "ExplicitMove");
    assert.equal(relayed.argumentAccess(0), "MoveArgument");
    const bare = "function pass<T>(value:owned<T>):T{return value;}function run():boolean{return pass(true);}";
    const refused = check(bare + good);
    assert.equal(refused.kind(), Rejected);
    assert.throws(() => refused.program());
    assert.equal(refused.diagnostics().at(0).code(), "BODY04");
});

test("a nested owned callback keeps its instantiated input mode and rejects read or mut callables", () => {
    const shared = `function take(value:owned<int32>):void{}
        function observeRead(value:int32):void{}
        function observeMut(value:mut<int32>):void{}
        function send<T>(consume:(value:owned<T>)=>void,input:owned<T>):void{consume(move(input));}`;
    const outcome = check(shared + "export function main():void{send<int32>(take,3);}");
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { child, use } = observe(program);
    const main = program.entry(program.root().entry()).value();
    const call = use(child(child(main.body(), 0), 0));
    assert.equal(call.argumentAccess(0), "ReadArgument");
    assert.equal(call.argumentAccess(1), "OwnedArgument");
    assert.equal(program.type(use(call.argumentAt(1)).type()).value().kind(), "Int32");
    const signature = program.type(call.callableType()).value();
    assert.equal(signature.parameterAccess(0), "ReadArgument");
    assert.equal(signature.parameterAccess(1), "OwnedArgument");
    const expectedCallback = program.type(signature.parameterType(0)).value();
    assert.equal(expectedCallback.kind(), "Callable");
    assert.equal(expectedCallback.parameterAccess(0), "OwnedArgument");
    assert.equal(expectedCallback.parameterType(0).same(signature.parameterType(1)), true);
    const actualCallback = program.type(use(call.argumentAt(0)).type()).value();
    assert.equal(actualCallback.kind(), "Callable");
    assert.equal(actualCallback.parameterAccess(0), "OwnedArgument");
    assert.equal(actualCallback.parameterType(0).same(expectedCallback.parameterType(0)), true);
    const sendEntry = program.entry(call.entry()).value();
    assert.equal(program.type(sendEntry.typeArgument(0)).value().kind(), "Int32");
    const invokeNode = child(child(sendEntry.body(), 0), 0);
    const invoke = program.use(invokeNode, sendEntry.context()).value();
    assert.equal(invoke.kind(), "ValueCall");
    assert.equal(invoke.argumentAccess(0), "OwnedArgument");
    const invokedCallback = program.type(invoke.callableType()).value();
    assert.equal(invokedCallback.parameterAccess(0), "OwnedArgument");
    assert.equal(invokedCallback.parameterType(0).same(signature.parameterType(1)), true);
    const onwardMove = program.use(invoke.argumentAt(0), sendEntry.context()).value();
    assert.equal(onwardMove.kind(), "ExplicitMove");
    assert.equal(onwardMove.argumentAccess(0), "MoveArgument");
    assert.ok(onwardMove.core());
    for (const mismatched of ["observeRead", "observeMut"]) {
        const refusal = check(shared + "export function main():void{send<int32>(" + mismatched + ",3);}");
        assert.equal(refusal.kind(), Rejected, mismatched);
        assert.throws(() => refusal.program());
    }
});
