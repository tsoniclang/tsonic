import { runReadings } from "./native.mjs";
import test from "node:test";
import { compileReading } from "./emit.mjs";
import { checkSizes } from "./sizes.mjs";

test("the fourteen Rust readings fit the reviewed source spans and run", () => {
    const outputs = Array.from({ length: 14 }, (_, i) => compileReading(i + 1));
    checkSizes(outputs);
    runReadings(outputs, [
        compileReading(13, "read"),
        compileReading(13, "caught"),
        compileReading(14, "turn"),
        compileReading(14, "closed"),
        compileReading(14, "closeFails"),
    ]);
});
