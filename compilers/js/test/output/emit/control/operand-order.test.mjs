import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

test("strict operands run left to right up to and including the first failure", async context => {
    const { compareOperandOrder } = await generated("operand-order");
    context.diagnostic(JSON.stringify(await compareOperandOrder(engine)));
});
