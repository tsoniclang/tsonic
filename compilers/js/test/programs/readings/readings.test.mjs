import { test } from "node:test";
import * as api from "../../../dist/index.mjs";
import { checkReadings } from "./check.mjs";

test("all fourteen typed body readings execute and fit their reviewed spans", async () => {
    await checkReadings(api);
});
