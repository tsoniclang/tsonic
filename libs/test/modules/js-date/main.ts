import { Date } from "js:date";

export function main(): void {
    const epoch = new Date(int64(0));
    if (epoch.getTime() !== 0 || epoch.getUTCFullYear() !== 1970) {
        throw new Error("epoch");
    }
    if ((Date.parse("1970-01-01T00:00:00Z") ?? -1) !== 0) {
        throw new Error("parse");
    }
}

// The checker validates these calls without executing host operations.

function checkDateConstruction(): void {
    new Date();
}
function checkDateNow(): void {
    Date.now();
}
function checkDateParse(text: string): void {
    Date.parse(text);
}

function checkDateUTC(
    year: int32,
    month: int32,
    day: int32,
    hours: int32,
    minutes: int32,
    seconds: int32,
    milliseconds: int32,
): void {
    Date.UTC(year, month, day, hours, minutes, seconds, milliseconds);
}

function checkDateGetTime(subject: Date): void {
    subject.getTime();
}
function checkDateGetUTCFullYear(subject: Date): void {
    subject.getUTCFullYear();
}
function checkDateGetUTCMonth(subject: Date): void {
    subject.getUTCMonth();
}
function checkDateGetUTCDate(subject: Date): void {
    subject.getUTCDate();
}
function checkDateGetUTCDay(subject: Date): void {
    subject.getUTCDay();
}
function checkDateGetUTCHours(subject: Date): void {
    subject.getUTCHours();
}
function checkDateGetUTCMinutes(subject: Date): void {
    subject.getUTCMinutes();
}
function checkDateGetUTCSeconds(subject: Date): void {
    subject.getUTCSeconds();
}
function checkDateGetUTCMilliseconds(subject: Date): void {
    subject.getUTCMilliseconds();
}
function checkDateGetFullYear(subject: Date): void {
    subject.getFullYear();
}
function checkDateGetMonth(subject: Date): void {
    subject.getMonth();
}
function checkDateGetDate(subject: Date): void {
    subject.getDate();
}
function checkDateGetDay(subject: Date): void {
    subject.getDay();
}
function checkDateGetHours(subject: Date): void {
    subject.getHours();
}
function checkDateGetMinutes(subject: Date): void {
    subject.getMinutes();
}
function checkDateGetSeconds(subject: Date): void {
    subject.getSeconds();
}
function checkDateGetMilliseconds(subject: Date): void {
    subject.getMilliseconds();
}
function checkDateGetTimezoneOffset(subject: Date): void {
    subject.getTimezoneOffset();
}
function checkDateToISOString(subject: Date): void {
    subject.toISOString();
}
function checkDateToUTCString(subject: Date): void {
    subject.toUTCString();
}
function checkDateToString(subject: Date): void {
    subject.toString();
}
function checkDateToDateString(subject: Date): void {
    subject.toDateString();
}
function checkDateToTimeString(subject: Date): void {
    subject.toTimeString();
}
