import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let client;
before(async () => { client = await compileClient("test/program/machine.tsonic.ts"); });

test("closed carrier identities preserve their exact element through ordinary type interning", () => {
    assert.equal(client.internedCarriers(), true);
});

const names = [
    "Allocate", "Capacity", "Put", "Read", "Edit", "Take", "End", "Transfer", "Slide", "Free",
    "Enclose", "Open", "Exclusive", "Access", "Inspect",
    "Init", "Load", "Store", "Exchange", "CompareExchange", "FetchAdd",
    "Len", "Push", "Insert", "Append", "AppendOwned", "Pop", "Remove", "Swap", "Clear", "Reserve", "Resize",
    "Part", "PartToChange",
    "CharCode", "Code8", "Code16", "FromCode",
    "Error", "NativeError",
    "ReplaceValue",
];

test("each closed machine action has a valid call and rejects missing or extra operands", () => {
    for (const [index, name] of names.entries()) assert.equal(client.validFixture(index), true, name);
    assert.equal(client.validFixture(names.length), false);
});

test("all compare-exchange pairs including unknown order codes", () => {
    const failures = [[0], [0, 1], [0], [0, 1], [0, 1, 4], []];
    for (const [order, allowed] of failures.entries()) {
        for (let failure = 0; failure <= 5; failure += 1) {
            assert.equal(client.validPair(order, failure), allowed.includes(failure), [order, failure].join("/"));
        }
    }
});

test("carrier, clone, slice bounds and order fields are action-specific", () => {
    assert.equal(client.refuseMalformed(), true);
});

test("driver references stay in their own tables and a raw obligation needs no empty text", () => {
    assert.equal(client.validDriverAndConditions(), true);
});
