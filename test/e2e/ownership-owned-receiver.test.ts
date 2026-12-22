import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function refuse(text: string, code: string) {
    const result = check(text);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), code, text);
    return issue;
}

test("new owners and explicit moves supply owned receivers without adding a positional argument", () => {
    const text = `class Token {
        finish(this: owned<Token>): Token { return move(this); }
    }
    export function main(): void {
        new Token().finish();
        let value = new Token();
        move(value).finish();
        value = new Token();
    }`;
    const program = check(text).program();
    const { use, child } = observe(program);
    const main = program.entry(program.root().entry()).value();
    const body = main.body();
    const fresh = use(child(child(body, 0), 0));
    const transferred = use(child(child(body, 2), 0));
    for (const call of [fresh, transferred]) {
        assert.equal(call.kind(), "MethodCall");
        assert.equal(call.receiverAccess(), "Owned");
        assert.equal(call.argumentCount(), 0);
        const receiver = call.receiver();
        assert.ok(receiver);
        const callee = use(call.callee());
        assert.equal(callee.kind(), "MethodTarget");
        assert.equal(callee.receiverAccess(), "Owned");
        assert.equal(callee.receiver()?.same(receiver), true);
        const signature = program.type(call.callableType()).value();
        assert.equal(signature.parameterCount(), 0);
        assert.throws(() => call.argumentAccess(0), RangeError);
    }
    const freshReceiver = fresh.receiver();
    const transferredReceiver = transferred.receiver();
    assert.ok(freshReceiver);
    assert.ok(transferredReceiver);
    assert.equal(use(freshReceiver).kind(), "Construct");
    assert.equal(use(transferredReceiver).kind(), "ExplicitMove");
});

test("a bare named owner cannot silently supply an owned receiver", () => {
    const text = `class Token {
        finish(this: owned<Token>): Token { return move(this); }
    }
    export function main(): void {
        const value = new Token();
        value.finish();
    }`;
    refuse(text, "BODY04");
});

test("owned receivers are writable and transferable once, unlike read or mutable receivers and interface witnesses", () => {
    const writable = `class Token {
        value: int32;
        constructor(value: int32) { this.value = value; }
        finish(this: owned<Token>): Token {
            this.value = 4;
            return move(this);
        }
    }
    export function main(): void { new Token(1).finish(); }`;
    assert.equal(check(writable).kind(), Accepted);
    const repeated = `class Token {
        finish(this: owned<Token>): Token {
            move(this);
            move(this);
            return move(this);
        }
    }` + good;
    refuse(repeated, "LOCAL01");
    for (const borrowed of [
        "class Token { borrow(this: Token): void { move(this); } }" + good,
        "class Token { borrow(this: mut<Token>): void { move(this); } }" + good,
    ]) {
        refuse(borrowed, "MOVE01");
    }
    const contract = "interface Finish<T> { finish(this: owned<this>): T; }";
    const goodWitness = contract + `class Good implements Finish<Good> {
        finish(this: owned<Good>): Good { return move(this); }
    }` + good;
    assert.equal(check(goodWitness).kind(), Accepted);
    const badWitness = contract + `class Bad implements Finish<Bad> {
        finish(this: Bad): Bad { return new Bad(); }
    }` + good;
    refuse(badWitness, "IMPL02");
});
