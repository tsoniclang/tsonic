import { Date } from "js:date";
import { console } from "js:console";

function expectParse(text: string, expected: int64 | null): void {
    const actual = Date.parse(text);
    if (expected === null) {
        if (actual !== null) throw new Error("expected null for " + text);
        return;
    }
    if (actual === null) throw new Error("expected value for " + text);
    if (actual !== expected) throw new Error("mismatch for " + text);
}

export function main(): void {
    expectParse("-000000-01-01T00:00:00Z", null);
    expectParse("+00000X-01-01T00:00:00Z", null);
    expectParse("2000-01-01T00:00:00.Z", null);
    expectParse("2000-01-01T00:00:00.1Z", 946684800100);
    expectParse("2000-01-01T00:00:00.09Z", 946684800090);
    expectParse("2000-01-01T00:00:00+01x00", null);
    expectParse("2000X01-01T00:00:00Z", null);
    expectParse("2000-01X01T00:00:00Z", null);
    expectParse("2000-01-0xT00:00:00Z", null);
    expectParse("2000-01-01T0x:00:00Z", null);
    expectParse("2000-01-01T00x00:00Z", null);
    expectParse("2000-01-01T00:0x:00Z", null);
    expectParse("2000-01-01T00:00:0xZ", null);
    expectParse("2000-01-01T00:00:00Z!", null);
    expectParse("2000-00-01T00:00:00Z", null);
    expectParse("2000-01-01T00:00:00.1", null);
    expectParse("2000-02-29", 951782400000);
    expectParse("1900-02-29", null);
    if (Date.UTC(2000, 1, 29, 0, 0, 0, -1) !== null) throw new Error("negative milliseconds");
    if (Date.UTC(2000, 1, 29, 0, 0, 0, 1000) !== null) throw new Error("millisecond overflow");
    console.log("date fraction ok");
}
