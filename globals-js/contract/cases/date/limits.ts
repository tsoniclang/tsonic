// Checks Date limits, out-of-range errors and signed years.
import { Date } from "js:globals";
import { console } from "js:globals";

const MIN_TIME: int64 = -8_640_000_000_000_000;
const MAX_TIME: int64 = 8_640_000_000_000_000;

function showDate(milliseconds: int64 | null): string {
    if (milliseconds === null) return "null";
    return new Date(milliseconds).toISOString();
}

function reportParse(label: string, text: string): void {
    console.log(`${label}: ${showDate(Date.parse(text))}`);
}

function reportUtc(label: string, year: int32, month: int32, day: int32): void {
    const value = Date.UTC(year, month, day, 0, 0, 0, 0);
    console.log(`${label}: ${showDate(value)}`);
}

function reportMade(label: string, milliseconds: int64): void {
    try {
        console.log(`${label}: ${new Date(milliseconds).toISOString()}`);
    } catch {
        console.log(`${label}: error`);
    }
}

export function main(): void {
    reportParse("parse min", "-271821-04-20T00:00:00.000Z");
    reportParse("parse max", "+275760-09-13T00:00:00.000Z");

    reportParse("parse last ahead", "+275760-09-13T23:59:00.000+23:59");
    reportParse("parse first behind", "-271821-04-19T00:01:00.000-23:59");

    reportUtc("utc min", -271821, 3, 20);
    reportUtc("utc max", 275760, 8, 13);

    reportUtc("utc last year", 2147483647, 11, 31);
    reportUtc("utc first year", -2147483648, 0, 1);

    reportMade("made min", MIN_TIME);
    reportMade("made max", MAX_TIME);

    reportParse("parse plus", "+010000-01-01T00:00:00.000Z");
    reportParse("parse minus", "-000001-01-01T00:00:00.000Z");
    reportUtc("utc plus", 10000, 0, 1);
    reportUtc("utc minus", -1, 0, 1);
}
