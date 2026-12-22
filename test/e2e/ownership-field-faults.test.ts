import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const pair = "class Pair {left:int32;right:int32;constructor(){this.left=1;this.right=2;}}";

test("open mutable field permits nonfailing operations before restoration", () => {
    const body = "function build(divisor:int32):Pair {let local=new Pair();" +
        "const old=move(local.left);" +
        "const total=local.right+old;" +
        "const decimal=float64(local.right)/2.0;" +
        "const constant=checked(1+2);" +
        "const half=checked(local.right/2);" +
        "const dynamic=old/2;" +
        "const skipped=true?1:local.right/divisor;" +
        "local.left=total+constant+half+dynamic;" +
        "const risky=local.right/divisor;" +
        "const used=risky+skipped+constant;" +
        "return move(local);}";
    const result = check(pair + body + good);
    assert.equal(result.kind(), Accepted);
});

test("faulting operations through an open field report MOVE02 at the operation", () => {
    const cases = [
        {
            body: "function build(divisor:int32):int32 {let local=new Pair();const old=move(local.left);" +
                "const risky=local.right/divisor;local.left=old;return risky+local.left;}",
            operation: "local.right/divisor"
        },
        {
            body: "function build(value:int32):int32 {let local=new Pair();const old=move(local.left);" +
                "const risky=checked(local.right+value);local.left=old;return risky+local.left;}",
            operation: "local.right+value"
        }
    ];
    for (const item of cases) {
        const text = pair + item.body + good;
        const result = check(text);
        assert.equal(result.kind(), Rejected, item.body);
        const errors = result.diagnostics();
        assert.equal(errors.count(), 1, item.body);
        const error = errors.at(0);
        assert.equal(error.code(), "MOVE02", item.body);
        const related = error.related().at(0).span();
        assert.equal(text.slice(related.start(), related.end()), "left");
        const span = error.span();
        assert.equal(text.slice(span.start(), span.end()), item.operation, item.body);
    }
});
