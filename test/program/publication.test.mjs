import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let client;
before(async () => { client = await compileClient("test/program/publication.tsonic.ts"); });

test("publication distinguishes an external named ast from a function of the language", () => {
    assert.equal(client.externalAllowed(false), true);
    assert.equal(client.externalAllowed(true), false);
});

test("published operands cannot read an evaluation quotation", () => {
    assert.equal(client.publishedOperand(false), true);
    assert.equal(client.publishedOperand(true), false);
});
