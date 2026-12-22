import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const ownedFirst = "function pair(first:owned<int32>,second:mut<int32>):void{}";
const mutFirst = "function pair(first:mut<int32>,second:owned<int32>):void{}";
const copyableToken = "class Token implements Copyable{}";
const finishOwned = "function finish(item:owned<Token>):void{}";

function refuse(text: string, code: string) {
    const result = check(text);
    assert.equal(result.kind(), Rejected, text);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), code, text);
    assert.throws(() => result.program());
    return issue;
}

test("an owned formal copies independently before a later mutable grant", () => {
    const input = ownedFirst + "export function main():void{let value:int32=2;pair(value,value);}";
    const result = check(input);
    assert.equal(result.kind(), Accepted, input);
    const program = result.program();
    const { child, use, item } = observe(program);
    const main = program.entry(program.root().entry()).value();
    const call = use(child(child(main.body(), 1), 0));
    assert.equal(call.argumentAccess(0), "OwnedArgument");
    assert.equal(call.argumentAccess(1), "MutArgument");
    const signature = program.type(call.callableType()).value();
    assert.equal(signature.parameterAccess(0), "OwnedArgument");
    assert.equal(signature.parameterAccess(1), "MutArgument");
    const declaration = program.type(use(item(0)).callableType()).value();
    assert.equal(declaration.parameterAccess(0), "OwnedArgument");
    assert.equal(declaration.parameterType(0).same(signature.parameterType(0)), true);
    const copied = use(call.argumentAt(0));
    assert.equal(copied.kind(), "LocalCopy");
    assert.equal(copied.local().same(child(main.body(), 0)), true);
    assert.equal(copied.type().same(signature.parameterType(0)), true);
    assert.equal(copied.storageType().same(signature.parameterType(0)), true);
    const reversed = mutFirst + "export function main():void{let value:int32=2;pair(value,value);}";
    const issue = refuse(reversed, "ACCESS03");
    assert.equal(issue.span().start(), reversed.lastIndexOf("value"));
});

test("fresh, moved and explicitly copied owners supply an owned formal while bare alternatives fail", () => {
    const text = copyableToken + finishOwned + "export function main():void{let item=new Token();" +
        "finish(new Token());finish(copy(item));finish(move(item));}";
    const program = check(text).program();
    const { child, use } = observe(program);
    const main = program.entry(program.root().entry()).value();
    for (const [index, kind] of ["Construct", "ExplicitCopy", "ExplicitMove"].entries()) {
        const call = use(child(child(main.body(), index + 1), 0));
        assert.equal(call.argumentAccess(0), "OwnedArgument");
        const argument = use(call.argumentAt(0));
        assert.equal(argument.kind(), kind);
        if (kind === "ExplicitMove") assert.equal(argument.argumentAccess(0), "MoveArgument");
    }
    refuse(copyableToken + finishOwned + "export function main():void{let item=new Token();finish(item);}", "BODY04");
    refuse(copyableToken + finishOwned +
        "export function main():void{let item=new Token();finish(true ? (false ? item : new Token()) : new Token());}", "BODY04");
});

test("a constructor handoff uses the selected owned slot and initializes the field from that owner", () => {
    const source = "class Token{}class Holder{item:Token;constructor(item:owned<Token>){this.item=move(item);}}" +
        "export function main():void{let token=new Token();";
    const outcome = check(source + "new Holder(move(token));}");
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { child, use } = observe(program);
    const main = program.entry(program.root().entry()).value();
    const call = use(child(child(main.body(), 1), 0));
    assert.equal(call.kind(), "Construct");
    assert.equal(call.argumentAccess(0), "OwnedArgument");
    assert.equal(use(call.argumentAt(0)).kind(), "ExplicitMove");
    refuse(source + "new Holder(token);}", "BODY04");
    refuse(source + "new Holder(move(token));move(token);}", "LOCAL01");
});

test("an exact owned overload is not retried against a broader read union", () => {
    const declarations = "class Token{}" + "function finish(value:owned<Token>):void{}" +
        "function finish(value:Token|null):void{}";
    assert.equal(check(declarations + good).kind(), Accepted);
    refuse(declarations + "export function main():void{let item=new Token();finish(item);}", "BODY04");
});
