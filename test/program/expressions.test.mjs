import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let check;
before(async () => {
    const client = await compileClient("test/program/expressions.tsonic.ts");
    check = (result, value, declarations = "") => client.expression(Buffer.from(
        declarations + "export function run(): " + result + " { return " + value + "; }"));
});

test("a numeric peer fixes the literal on either side and a shift checks the width", () => {
    assert.equal(check("int8", "1 + int8(2)"), "Int8");
    assert.equal(check("int8", "int8(2) + 1"), "Int8");
    assert.equal(check("int8", "int8(1) << 7"), "Int8");
    assert.equal(check("int8", "int8(1) << 8"), "NUM04");
    assert.equal(check("int8", "int8(1) << uint32(8)"), "NUM04");
    assert.equal(check("int8", "int8(1) + int16(2)"), "BODY03");
});

test("known tests retain comparison, negation, conditional choice and string meaning", () => {
    assert.equal(check("boolean", "1 < 2"), "true");
    assert.equal(check("boolean", "!false"), "true");
    assert.equal(check("boolean", "false || true"), "true");
    assert.equal(check("boolean", '("word" === "word") ? true : false'), "true");
    assert.equal(check("boolean", "true ? true : 1"), "BODY03");
});

test("the chosen function supplies input and result types and checked scopes require a real operation", () => {
    const declaration = "function widen(x: int8): int16 { return int16(x); }\n";
    assert.equal(check("int16", "widen(127)", declaration), "Int16");
    assert.equal(check("int16", "widen()", declaration), "CALL02");
    assert.equal(check("int16", "widen(128)", declaration), "CALL03");
    assert.equal(check("int16", "widen(true)", declaration), "CALL03");
    assert.equal(check("int32", "checked(1 + 2)"), "Int32");
    assert.equal(check("int32", "checked(checked(1 + 2))"), "NUM03");
});

test("a flat chain does not use the host stack for typing", () => {
    assert.equal(check("int32", "1" + " + 1".repeat(10000)), "Int32");
});
