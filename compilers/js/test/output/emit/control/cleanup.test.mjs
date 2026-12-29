import assert from "node:assert/strict";
import test from "node:test";
import { examples, native } from "../../../support/run-text.mjs";

for (const [name, sample] of Object.entries(await examples("ownership/finish/when-leaving"))) {
    const failures = sample.calls.filter(row => row.throws !== undefined);
    if (!failures.length) {
        continue;
    }
    test("the native error retains its category and operation in " + name, async () => {
        const api = await native(sample, [...new Set(failures.map(row => row.call))]);
        for (const row of failures) {
            const fault =
                row.call === "unwind"
                    ? { category: "Overflow", operation: "Add" }
                    : { category: "ZeroDivisor", operation: "Divide" };
            assert.throws(() => api[row.call](...row.with), fault);
        }
    });
}
