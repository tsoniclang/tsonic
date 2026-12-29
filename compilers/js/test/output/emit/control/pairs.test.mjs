import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { groups, runPairs } = await generated("pairs");

const every = process.env.EVERY === undefined ? undefined : Number(process.env.EVERY),
    from = Number(process.env.FROM ?? 0);
for (const group of groups({ every, from })) {
    test(group[0] + " agrees with the model on each path", async context => {
        context.diagnostic(JSON.stringify(await runPairs(engine, group, every === undefined)));
    });
}
