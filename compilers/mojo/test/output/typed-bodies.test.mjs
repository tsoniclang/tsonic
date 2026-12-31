import { test } from "node:test";
import { runReading } from "../support/readings/values.mjs";
import { readings, renderReading } from "../support/readings/bodies.mjs";
import { measureReadings, readingSpan } from "../support/readings/sizes.mjs";

test("all fourteen typed bodies reach the Mojo writer within their reviewed size limits", () => {
    const rows = readings.map(reading => {
        const [number, name] = reading;
        return readingSpan(number, name, renderReading(reading));
    });
    measureReadings(rows);
});

for (const reading of readings) {
    const [number, name] = reading;
    test("typed body " + number + " " + name + " runs natively", () => {
        runReading(number, renderReading(reading));
    });
}
