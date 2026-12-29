import { startsWith } from "common:text";
// Checks Date limits, out-of-range errors and signed years.
import { Date } from "js:date";
import { console } from "js:console";

const MIN_TIME: int64 = -8_640_000_000_000_000;
const MAX_TIME: int64 = 8_640_000_000_000_000;

function showDate(milliseconds: int64 | null): string {
    if (milliseconds === null) {
        return "null";
    }
    return new Date(milliseconds).toISOString();
}

function reportParse(label: string, text: string): void {
    console.log(`${label}: ${showDate(Date.parse(text))}`);
}

function reportMade(label: string, milliseconds: int64): void {
    try {
        console.log(`${label}: ${new Date(milliseconds).toISOString()}`);
    } catch {
        console.log(`${label}: error`);
    }
}

export function main(): void {
    reportParse("parse below", "-271821-04-19T23:59:59.999Z");
    reportParse("parse above", "+275760-09-13T00:00:00.001Z");
    reportParse("parse last behind", "+275760-09-13T00:00:00.000-00:01");
    reportParse("parse first ahead", "-271821-04-20T00:00:00.000+00:01");
    const below = Date.UTC(-271821, 3, 19, 23, 59, 59, 999);
    console.log(`utc below: ${showDate(below)}`);
    const above = Date.UTC(275760, 8, 13, 0, 0, 0, 1);
    console.log(`utc above: ${showDate(above)}`);
    reportMade("made below", MIN_TIME - 1);
    reportMade("made above", MAX_TIME + 1);
    try {
        new Date(1000000, 0);
    } catch (error) {
        if (error.message.startsWith("ERR_OUT_OF_RANGE:")) {
            console.log("out of range");
        }
    }
}
