import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { conditions, checkConditions } = await generated("conditions");

const sample = {
    step: Number(process.env.STEP ?? 97),
    count: Number(process.env.COUNT ?? 400),
    first: Number(process.env.FIRST ?? 0),
};
for (const group of conditions(sample)) {
    test(group[0] + " leaves no owner unfinished", async context => {
        context.diagnostic(JSON.stringify(await checkConditions(engine, group)));
    });
}
