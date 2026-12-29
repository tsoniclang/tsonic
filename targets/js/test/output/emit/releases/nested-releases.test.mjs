import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { emit } from "../../../support/adapter.mjs";

const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const { compiler } = await import(new URL("current.mjs", cases));
const { compareReleases } = await import(new URL("generated/releases.mjs", cases));

test("random nested values are released once and in order, also after an error", async context => {
    context.diagnostic(JSON.stringify(await compareReleases(compiler(api, emit), 80)));
});
