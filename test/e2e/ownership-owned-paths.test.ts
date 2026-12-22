import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function inspect(text: string) {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted, text);
    const program = outcome.program();
    const reader = observe(program);
    const entry = program.entry(reader.use(reader.item(0)).entry()).value();
    return { child: reader.child, use: reader.use, body: entry.body() };
}

function refused(text: string, code: string): void {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), code, text);
}

test("copyable conditional leaves passed to an owned formal copy while the test reads", () => {
    const reader = inspect(
        "function choose(flag:boolean,left:int32,right:int32):void{accept(flag?left:right);}" +
        "function accept(value:owned<int32>):void{}");
    const statement = reader.child(reader.body, 0);
    const call = reader.child(statement, 0);
    const argument = reader.use(call).argumentAt(0);
    assert.equal(reader.use(argument).kind(), "Conditional");
    assert.equal(reader.use(reader.child(argument, 0)).kind(), "ParameterRead");
    assert.equal(reader.use(reader.child(argument, 1)).kind(), "ParameterCopy");
    assert.equal(reader.use(reader.child(argument, 2)).kind(), "ParameterCopy");
});

test("copyable coalesce leaves passed to an owned formal copy both result sources", () => {
    const reader = inspect(
        "function choose(input:int32|null,fallback:int32):void{accept(input??fallback);}" +
        "function accept(value:owned<int32>):void{}");
    const statement = reader.child(reader.body, 0);
    const call = reader.child(statement, 0);
    const argument = reader.use(call).argumentAt(0);
    assert.equal(reader.use(argument).kind(), "Coalesce");
    assert.equal(reader.use(reader.child(argument, 0)).kind(), "ParameterCopy");
    assert.equal(reader.use(reader.child(argument, 1)).kind(), "ParameterCopy");
});

test("a noncopyable conditional is accepted when both named arms explicitly move", () => {
    const support = "class Packet{value:int32;constructor(value:int32){this.value=value;}}" +
        "function accept(value:owned<Packet>):void{}";
    const outcome = check(support +
        "function choose(flag:boolean):void{let left:Packet=new Packet(1);let right:Packet=new Packet(2);" +
        "accept(flag?move(left):move(right));}" + good);
    assert.equal(outcome.kind(), Accepted);
});

test("a bare noncopyable named leaf is rejected with BODY04 for conditional and coalesce", () => {
    const support = "class Packet{value:int32;constructor(value:int32){this.value=value;}}" +
        "function accept(value:owned<Packet>):void{}";
    refused(support +
        "function choose(flag:boolean):void{let left:Packet=new Packet(1);let right:Packet=new Packet(2);" +
        "accept(flag?move(left):right);}", "BODY04");
    refused(support +
        "function choose(input:Packet|null):void{let fallback:Packet=new Packet(3);" +
        "accept(input??fallback);}", "BODY04");
});

test("preparing the same owner on both conditional arms leaves it unavailable afterward", () => {
    const support = "class Packet{value:int32;constructor(value:int32){this.value=value;}}" +
        "function accept(value:owned<Packet>):void{}";
    refused(support +
        "function choose(flag:boolean):void{let packet:Packet=new Packet(1);" +
        "accept(flag?move(packet):move(packet));const after:Packet=packet;}", "LOCAL01");
});
