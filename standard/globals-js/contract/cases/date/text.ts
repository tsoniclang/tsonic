// Checks ISO 8601 parsing, truncation and refused texts.
import { Date } from "js:globals";
import { console } from "js:globals";

function showDate(milliseconds: int64 | null): string {
    if (milliseconds === null) return "null";
    return new Date(milliseconds).toISOString();
}

function report(label: string, text: string): void {
    const value = Date.parse(text);
    console.log(`${label}: ${showDate(value)}`);
}

export function main(): void {
    report("date", "1970-01-01");
    report("leap", "2024-02-29");
    report("timeZ", "1969-12-31T23:59:59.999Z");
    report("hmZ", "2024-01-01T00:00Z");
    report("hmssZ", "2024-01-01T00:00:00Z");
    report("frac3", "2024-01-01T00:00:00.123Z");
    report("frac9", "2024-01-01T00:00:00.123456789Z");
    report("frac4", "1969-12-31T23:59:59.9999Z");
    report("ahead", "2024-01-01T02:00+02:00");
    report("behind", "2024-01-01T00:00-05:00");
    report("half", "2024-01-01T00:30+00:30");
    report("no zone", "2024-01-01T00:00");
    report("bad day", "2023-02-29");
    report("bad month", "2024-13-01");
    report("bad hour", "2024-01-01T25:00Z");
    report("bad minute", "2024-01-01T00:60Z");
    report("bad second", "2024-01-01T00:00:61Z");
    report("frac10", "2024-01-01T00:00:00.1234567890Z");
    report("short year", "2024-1-01");
    report("bad zone", "2024-01-01T00:00+2:00");
    report("bad zone min", "2024-01-01T00:00+00:60");
    report("trailing", "2024-01-01X");
    report("junk", "not a date");
}
