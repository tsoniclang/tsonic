import assert from "node:assert/strict";
import { test } from "node:test";
import { check, good } from "../fixtures/consumer.ts";
import { Accepted } from "../reader/client.mjs";

test("the int32 literal selects the int32 overload", () => {
    const result=check("function choose(n:int16):int16{return n;} function choose(n:int32):int32{return n;}" +
        "const n:int32=comptime(choose(128));"+good);
    assert.equal(result.kind(),Accepted);
});
