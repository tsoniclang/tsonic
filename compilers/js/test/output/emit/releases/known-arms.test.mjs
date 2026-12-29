import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { knownArms } = await generated("known-arms");

test("each owner in a union with an arm that needs a finish ends once", async context => {
    context.diagnostic(JSON.stringify(await knownArms(engine, 4000)));
});
