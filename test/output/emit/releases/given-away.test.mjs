import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { givenAway } = await generated("given-away");

test("an owner given away and its replacement are released once", async context => {
    context.diagnostic(JSON.stringify(await givenAway(engine, Number(process.env.EVERY ?? 8))));
});
