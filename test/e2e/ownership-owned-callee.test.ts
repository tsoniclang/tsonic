import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function accepted(text: string) {
    const result = check(text);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function refusal(text: string, code: string) {
    const result = check(text);
    assert.equal(result.kind(), Rejected, text);
    assert.equal(result.diagnostics().at(0).code(), code, text);
    assert.throws(() => result.program());
}

test("owned callee transfers expose checked parameter operations and exact slots", () => {
    const text = "class Token{}" +
        "function transfer(item:owned<Token>):Token{" +
        "const first=move(item);" +
        "item=move(first);" +
        "return move(item);" +
        "}" + good;
    const program = accepted(text);
    const { child, use, item } = observe(program);
    const entry = program.entry(use(item(1)).entry()).value();
    const signature = program.type(use(item(1)).callableType()).value();
    assert.equal(signature.parameterAccess(0), "OwnedArgument");
    assert.equal(program.type(signature.parameterType(0)).value().kind(), "Nominal");
    assert.equal(signature.parameterType(0).same(entry.resultType()), true);
    const body = entry.body();
    const declaration = child(body, 0);
    const initial = use(child(declaration, 1));
    assert.equal(initial.kind(), "ExplicitMove");
    assert.equal(initial.argumentAccess(0), "MoveArgument");
    const initialRead = use(initial.argumentAt(0));
    assert.equal(initialRead.kind(), "ParameterRead");
    assert.equal(initialRead.parameterPosition(), 0);
    assert.throws(() => initial.callableType());
    assert.throws(() => initial.entry());
    const initialTarget = use(initial.callee());
    assert.equal(initialTarget.kind(), "MoveTarget");
    const operation = initial.core();
    assert.ok(operation);
    assert.equal(initialTarget.core()?.same(operation), true);
    assert.equal(program.core(operation).value().name(), "move");
    assert.equal(initial.type().same(signature.parameterType(0)), true);
    const assignmentNode = child(child(body, 1), 0);
    const assignment = use(assignmentNode);
    assert.equal(assignment.kind(), "InitializeParameter");
    assert.equal(assignment.parameterPosition(), 0);
    const place = use(child(assignmentNode, 0));
    assert.equal(place.kind(), "ParameterPlace");
    assert.equal(place.parameterPosition(), 0);
    const restore = use(child(assignmentNode, 1));
    assert.equal(restore.kind(), "ExplicitMove");
    const restoredRead = use(restore.argumentAt(0));
    assert.equal(restoredRead.kind(), "LocalRead");
    assert.equal(restoredRead.local().same(declaration), true);
    const returned = use(child(child(body, 2), 0));
    assert.equal(returned.kind(), "ExplicitMove");
    const finalRead = use(returned.argumentAt(0));
    assert.equal(finalRead.kind(), "ParameterRead");
    assert.equal(finalRead.parameterPosition(), 0);
});

test("owned scalar formal reinstallation follows RHS, branch and loop flow", () => {
    const refresh = "function refresh(item:owned<int32>):int32{item=move(item);return move(item);}";
    const choose = "function choose(flag:boolean,item:owned<int32>):int32{if(flag)move(item);item=3;return move(item);}";
    const repeat = "function repeat(count:int32,item:owned<int32>):int32{let index:int32=0;" +
        "while(index<count){move(item);item=1;index+=1;}return move(item);}";
    const program = accepted(refresh + choose + repeat + good);
    const { child, use, item } = observe(program);
    const refreshBody = program.entry(use(item(0)).entry()).value().body();
    const refreshNode = child(child(refreshBody, 0), 0);
    const refreshAssignment = use(refreshNode);
    assert.equal(refreshAssignment.kind(), "InitializeParameter");
    assert.equal(refreshAssignment.parameterPosition(), 0);
    const chooseBody = program.entry(use(item(1)).entry()).value().body();
    const chooseNode = child(child(chooseBody, 1), 0);
    assert.equal(use(chooseNode).kind(), "ConditionalParameterWrite");
    assert.equal(use(chooseNode).parameterPosition(), 1);
    assert.equal(use(child(chooseNode, 0)).parameterPosition(), 1);
    const chooseReturn = use(child(child(chooseBody, 2), 0));
    assert.equal(use(chooseReturn.argumentAt(0)).parameterPosition(), 1);
});

test("owned transfers reject absent readiness and loan operands", () => {
    refusal("function read(value:int32):int32{return move(value);}" + good, "MOVE01");
    refusal("function loan(value:mut<int32>):int32{return move(value);}" + good, "MOVE01");
    refusal("function twice(item:owned<int32>):int32{const first=move(item);return move(item);}" + good, "LOCAL01");
    refusal("function partial(flag:boolean,item:owned<int32>):int32{if(flag)move(item);return move(item);}" + good, "LOCAL01");
    refusal("function drain(count:int32,item:owned<int32>):int32{let index:int32=0;" +
        "while(index<count){move(item);index+=1;}return 1;}" + good, "LOCAL01");
});
