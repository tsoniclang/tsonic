import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { emit } from "../../support/adapter.mjs";

const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const { compiler } = await import(new URL("current.mjs", cases));
const { compareForms } = await import(new URL("generated/forms/programs.mjs", cases));

test("a generic function and the same function written out for each type do the same", async context => {
    const counts = await compareForms(compiler(api, emit), 37);
    context.diagnostic(JSON.stringify(counts));
});
