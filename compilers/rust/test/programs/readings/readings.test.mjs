import test from "node:test";
import { compileReading } from "./emit.mjs";
import { checkSizes } from "./sizes.mjs";

test("the fourteen Rust readings fit the reviewed source spans", () => {
    const outputs = Array.from({ length: 14 }, (_, i) => compileReading(i + 1));
    checkSizes(outputs);
});
