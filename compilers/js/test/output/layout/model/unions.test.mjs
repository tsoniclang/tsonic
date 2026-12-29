import assert from "node:assert/strict";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../../../build/target.mjs";
import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";

const { compareUnions } = await generated("unions");

test("each union keeps its value when used as another union", async context => {
    context.diagnostic(JSON.stringify(await compareUnions(engine)));
});

test("the position of the last union arm fits in the chosen number of bytes", async () => {
    const { armBytes } = await compileClient("src/layout/model/memory.ts", { contracts: target.contracts });
    assert.deepEqual(
        [256, 257, 65536, 65537].map(count => armBytes(count)),
        [1, 2, 2, 4],
    );
});
