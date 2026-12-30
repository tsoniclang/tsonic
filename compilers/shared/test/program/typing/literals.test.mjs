import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let fit;
before(async () => {
    const client = await compileClient("test/program/typing/literals.tsonic.ts");
    fit = (text, domain = "default") => client.sample(Buffer.from("const n = " + text + ";"), domain);
});

test("a sign may bring a grouped magnitude into the exact signed range", () => {
    assert.equal(fit("-((128))", "int8"), "Int8");
    assert.equal(fit("128", "int8"), "NUM01");
    assert.equal(fit("-129", "int8"), "NUM01");
    assert.equal(fit("-1", "uint8"), "NUM01");
    assert.equal(fit("255", "uint8"), "UInt8");
    assert.equal(fit("256", "uint8"), "NUM01");
});

test("a literal keeps its default domain unless a destination constrains it", () => {
    assert.equal(fit("1"), "Int32");
    assert.equal(fit("0.5"), "Float64");
    assert.equal(fit("0.5", "int8"), "NUM01");
    assert.equal(fit("1", "preferred"), "Int32");
    assert.equal(fit("1", "ambiguous"), "NUM02");
    assert.equal(fit("400", "ambiguous"), "Int16");
});
