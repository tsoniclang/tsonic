// Checks Date getters, UTC month handling and impossible dates.
import { Date } from "js:globals";
import { console } from "js:globals";

function showDate(milliseconds: int64 | null): string {
    if (milliseconds === null) return "null";
    return new Date(milliseconds).toISOString();
}

function reportDate(label: string, date: Date): void {
    let line = `${label} t=${date.getTime()} y=${date.getUTCFullYear()}`;
    line += ` mo=${date.getUTCMonth()} d=${date.getUTCDate()} wd=${date.getUTCDay()}`;
    line += ` h=${date.getUTCHours()} mi=${date.getUTCMinutes()}`;
    line += ` s=${date.getUTCSeconds()} ms=${date.getUTCMilliseconds()}`;
    console.log(line);
}

function reportUtc(label: string, year: int32, month: int32, day: int32): void {
    const value = Date.UTC(year, month, day, 0, 0, 0, 0);
    console.log(`${label}: ${showDate(value)}`);
}

export function main(): void {
    reportDate("zero", new Date(0));
    reportDate("minus1", new Date(-1));
    reportDate("leap", new Date(951782400000));
    reportDate("chosen", new Date(1704164645006));

    for (let month: int32 = 0; month < 12; month += 1) {
        reportUtc(`month ${month}`, 2024, month, 1);
    }

    reportUtc("bad month low", 2024, -1, 1);
    reportUtc("bad month high", 2024, 12, 1);
    reportUtc("bad feb 29", 2023, 1, 29);
    reportUtc("bad feb 30", 2024, 1, 30);
    reportUtc("bad apr 31", 2023, 3, 31);
    reportUtc("bad day zero", 2023, 0, 0);
    reportUtc("bad day 32", 2023, 0, 32);
    reportUtc("year 99", 99, 0, 1);
}
