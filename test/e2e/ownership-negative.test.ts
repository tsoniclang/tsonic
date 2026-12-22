import assert from "node:assert/strict";
import { test } from "node:test";
import { Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

function refusal(text: string, code: string) {
    const result = check(text);
    assert.equal(result.kind(), Rejected, text);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), code, text);
    return issue;
}

test("invalid move calls match copy and reject non-place operands", () => {
    const calls = 'import { move, copy } from "tsonic/core";@reference class File{}function bad(owner:File):void{';
    refusal(calls + "move();}" + good, "CALL02");
    refusal(calls + "copy();}" + good, "CALL02");
    refusal(calls + "copy<int32>(owner);}" + good, "SIG03");
    refusal(calls + "move<int32>(owner);}" + good, "SIG03");
    refusal('import { copy } from "tsonic/core";function bad():void{const value=copy;}' + good, "BODY05");
    refusal('import { move } from "tsonic/core";function bad():void{const value=move;}' + good, "BODY05");
    refusal('import { move } from "tsonic/core";@reference class File{}function bad(owner:mut<File>):void{move(owner);}' + good, "MOVE01");
    refusal('import { move } from "tsonic/core";function bad():void{move(1);}' + good, "MOVE01");
    refusal('import { move } from "tsonic/core";const value:int32=1;function bad():void{move(value);}' + good, "MOVE01");
    refusal('import { copy, move } from "tsonic/core";class File implements Copyable{}function bad(owner:File):void{move(copy(owner));}' + good, "MOVE01");
    refusal('import { move } from "tsonic/core";@reference class File{}function bad():void{let owner=new File();move(move(owner));}' + good, "MOVE01");
});

test("moving a consumed local reports the second operand against its declaration", () => {
    const text = 'import { move } from "tsonic/core";@reference class File{}function bad():void{let owner=new File();move(owner);move(owner);}' + good;
    const issue = refusal(text, "LOCAL01");
    assert.equal(issue.span().start(), text.lastIndexOf("owner"));
    assert.equal(issue.related().count(), 1);
    assert.equal(issue.related().at(0).span().start(), text.indexOf("owner"));
});
