import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const effects = `@reference class Token { constructor() {} }
function inspect(value: Token): boolean { return true; }`;

function sample(body: string): string {
    return effects + "function run(flag:boolean):void{" + body + "}" + good;
}

function expect(body: string, error?: string): void {
    const outcome = check(sample(body));
    assert.equal(outcome.kind(), error === undefined ? Accepted : Rejected, body);
    if (error !== undefined) assert.equal(outcome.diagnostics().at(0).code(), error, body);
}

test("conditional and short-circuit consumption follows only the selected path", () => {
    expect("let token=new Token();false&&inspect(move(token));inspect(move(token));");
    expect("let token=new Token();true||inspect(move(token));inspect(move(token));");
    expect("let token=new Token();false?inspect(move(token)):false;inspect(move(token));");
    expect("let token=new Token();true?false:inspect(move(token));inspect(move(token));");
    expect("let token=new Token();true&&inspect(move(token));inspect(move(token));", "LOCAL01");
    expect("let token=new Token();false||inspect(move(token));inspect(move(token));", "LOCAL01");
    expect("let token=new Token();true?inspect(move(token)):false;inspect(move(token));", "LOCAL01");
    expect("let token=new Token();flag&&inspect(move(token));inspect(move(token));", "LOCAL01");
    expect("let token=new Token();flag||inspect(move(token));inspect(move(token));", "LOCAL01");
    expect("let token=new Token();flag?inspect(move(token)):false;inspect(move(token));", "LOCAL01");
    expect("let token=new Token();flag?false:inspect(move(token));inspect(move(token));", "LOCAL01");
});

test("both conditional arms move and overwriting the moved place reinitializes it", () => {
    expect("let token=new Token();flag?inspect(move(token)):inspect(move(token));inspect(move(token));", "LOCAL01");
    expect("let token=new Token();flag?inspect(move(token)):inspect(move(token));token=new Token();inspect(move(token));");
    expect("let token=new Token();flag&&inspect(move(token));token=new Token();inspect(move(token));");
    expect("let token=new Token();flag?inspect(move(token)):false;token=new Token();inspect(move(token));");
});
