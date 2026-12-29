import { test } from "node:test";
import { engine, generated } from "../../support/generated.mjs";

const { writtenComparisons } = await generated("written");

test("a generic function agrees with the version with types written out", async context => {
    context.diagnostic(JSON.stringify(await writtenComparisons(engine)));
});
