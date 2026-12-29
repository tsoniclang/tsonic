import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { bodies } = await generated("bodies");

test("a body finishes and releases each value once, in the order of the language", async context => {
    const count = Number(process.env.COUNT ?? 1000),
        seed = Number(process.env.SEED ?? 1);
    context.diagnostic(JSON.stringify(await bodies(engine, { count, seed })));
});
