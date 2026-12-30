import test from "node:test";
import { fileURLToPath } from "node:url";
import { shared } from "../../support/adapter.mjs";

const { bodyClient } = await shared("../program/bodies.mjs");
const { emissionCoverage, sequentialCoverage } = await shared("../program/control/emission.mjs");

test("the clear replacement obligation and empty break survive all planning reads", async () => {
    // The shared test compiler resolves client modules from its package root.
    const previous = process.cwd();
    try {
        process.chdir(fileURLToPath(new URL("../", import.meta.resolve("@tsonic/host/build"))));
        const api = await bodyClient([
            "test/program/bodies/phase.tsonic.ts",
            "test/program/bodies/read.tsonic.ts",
            "test/program/bodies/variants.tsonic.ts",
            "test/program/bodies/coverage.tsonic.ts",
        ]);
        await emissionCoverage(api);
        await sequentialCoverage(api);
    } finally {
        process.chdir(previous);
    }
});
