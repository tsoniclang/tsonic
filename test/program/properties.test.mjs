import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let read;
before(async () => {
    const client = await compileClient("test/program/properties.tsonic.ts");
    const sample = client.sample();
    read = index => [
        client.borrows(sample, index) && "borrow",
        client.bitwise(sample, index) && "bits",
        client.sendable(sample, index) && "send",
        client.shareable(sample, index) && "share",
    ].filter(Boolean).join(" ");
});

test("Stored loans restrict nonempty arrays, with separate read and exclusive modes", () => {
    assert.equal(read(0), "bits send share");
    assert.equal(read(1), "borrow bits");
    assert.equal(read(2), "borrow");
    assert.equal(read(3), "bits send share");
    assert.equal(read(4), "borrow");
});

test("A restriction passes through a recursive class group and returns through Shared", () => {
    for (const position of [5, 6, 7]) assert.equal(read(position), "");
});

test("Cleanup, methods and each kind of handle impose independent restrictions", () => {
    assert.equal(read(8), "send share");
    assert.equal(read(9), "bits send");
    assert.equal(read(10), "");
    assert.equal(read(11), "send share");
    assert.equal(read(12), "send");
});

test("An unknown receiver is conservative and a missing layout is an error", () => {
    assert.equal(read(13), "borrow");
    assert.throws(() => read(14), /Missing closed properties/);
});

test("A stored loan reaches the union, array and enclosing class and returns down the recursive link", () => {
    for (const position of [15, 16, 17, 18]) assert.equal(read(position), "borrow");
});
