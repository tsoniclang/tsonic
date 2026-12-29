import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { compareUnions } = await generated("unions");

test("each union keeps its value when used as another union", async context => {
    context.diagnostic(JSON.stringify(await compareUnions(engine)));
});
