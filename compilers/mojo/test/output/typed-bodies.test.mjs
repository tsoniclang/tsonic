import { test } from "node:test";
import { readings, renderReading } from "../support/readings.mjs";
import { measureReadings, readingSpan } from "../support/reading-sizes.mjs";

test("all fourteen typed bodies reach the Mojo writer within their reviewed size limits", () => {
    const rows = readings.map(reading => {
        const [number, name] = reading;
        return readingSpan(number, name, renderReading(reading));
    });
    measureReadings(rows);
});
