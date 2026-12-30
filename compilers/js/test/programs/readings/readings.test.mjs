import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { checkReadings } from "./check.mjs";

test("all fourteen typed body readings execute and fit their reviewed spans", async () => {
    await checkReadings(api);
});
