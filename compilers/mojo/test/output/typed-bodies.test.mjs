import { test } from "node:test";
import { readings, renderReading } from "../support/readings.mjs";
for (const reading of readings) {
    const [number, name] = reading;
    test("typed body " + number + " writes " + name, () => {
        renderReading(reading);
    });
}
