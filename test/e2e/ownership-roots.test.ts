import assert from "node:assert/strict";
import { test } from "node:test";
import { Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function refusal(text: string, code: string) {
    const result = check(text);
    assert.equal(result.kind(), Rejected, text);
    assert.equal(result.diagnostics().at(0).code(), code, text);
}

test("explicit move retains its core operation, owner read and exact nominal result", () => {
    const input = 'import { move as take } from "tsonic/core";' +
        "@reference class File{}" +
        "function consume():File{const owner=new File();return (take)(owner);}" + good;
    const program = check(input).program();
    const { child, use, item } = observe(program);
    const consume = program.entry(use(item(2)).entry()).value();
    const owner = child(consume.body(), 0);
    const call = use(child(child(consume.body(), 1), 0));
    const target = use(child(call.callee(), 0));
    assert.equal(call.kind(), "ExplicitMove");
    assert.equal(call.argumentAccess(0), "MoveArgument");
    assert.throws(() => call.callableType());
    assert.throws(() => call.entry());
    assert.equal(target.kind(), "MoveTarget");
    const operation = call.core();
    assert.ok(operation);
    assert.equal(target.core()?.same(operation), true);
    assert.equal(program.core(operation).value().name(), "move");
    const argument = use(call.argumentAt(0));
    assert.equal(argument.kind(), "LocalRead");
    assert.equal(argument.local().same(owner), true);
    assert.equal(call.type().same(consume.resultType()), true);
    assert.equal(program.type(call.type()).value().kind(), "Nominal");
});

test("move is intrinsic only for owned places, not a user spelling or temporary", () => {
    const plain = "function move(value:int32):int32{return value;}" +
        "function use(value:int32):int32{return move(value);}" + good;
    const program = check(plain).program();
    const { child, use, item } = observe(program);
    const useValue = program.entry(use(item(1)).entry()).value();
    assert.equal(use(child(child(useValue.body(), 0), 0)).kind(), "SourceCall");
    const prefix = 'import { move as take } from "tsonic/core";@reference class File{}';
    refusal(prefix + "function bad():File{return (take)(new File());}" + good, "MOVE01");
    refusal(prefix + "function bad(owner:File):File{return (take)(owner);}" + good, "MOVE01");
});
