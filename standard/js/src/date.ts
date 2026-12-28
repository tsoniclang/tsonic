import { DateTimeFormatOptions, localDate } from "./intl/dates";
import { emptyLocales, oneLocale } from "./intl/options";
// Owns the Date API: range checks, construction, accessors, and ISO conversion.
import { inRange } from "./date/range";
import { daysFrom, Moment, momentOf, millisecondsOf, weekday } from "./date/calendar";
import { localMoment, wallMilliseconds } from "./date/local";
import { parse, write } from "./date/iso";

declare function nativeLocalInstant(localMilliseconds: int64): int64;
declare function nativeNow(): int64;
declare function nativeLocalOffset(milliseconds: int64): int32;
declare function nativeToUTCString(milliseconds: int64): string;
declare function nativeToString(milliseconds: int64): string;
declare function nativeToDateString(milliseconds: int64): string;
declare function nativeToTimeString(milliseconds: int64): string;

function localOf(milliseconds: int64): Moment {
    return localMoment(milliseconds, nativeLocalOffset(milliseconds));
}

function localDayOf(milliseconds: int64): int32 {
    const moment = localOf(milliseconds);
    return weekday(daysFrom(moment.year, moment.month, moment.day));
}

function fromLocal(parts: int32[7]): int64 {
    const result = nativeLocalInstant(wallMilliseconds(parts));
    if (!inRange(result)) throw new Error("ERR_OUT_OF_RANGE: Date is outside the supported range");
    return result;
}

export class Date {
    private milliseconds: int64;

    constructor() {
        this.milliseconds = nativeNow();
    }

    constructor(milliseconds: int64) {
        if (!inRange(milliseconds)) {
            throw new Error("ERR_OUT_OF_RANGE: Date is outside the supported range");
        }
        this.milliseconds = milliseconds;
    }

    constructor(year: int32, month: int32) {
        const parts: int32[7] = [year, month, 1, 0, 0, 0, 0];
        this.milliseconds = fromLocal(parts);
    }

    constructor(year: int32, month: int32, day: int32) {
        const parts: int32[7] = [year, month, day, 0, 0, 0, 0];
        this.milliseconds = fromLocal(parts);
    }

    constructor(year: int32, month: int32, day: int32, hours: int32) {
        const parts: int32[7] = [year, month, day, hours, 0, 0, 0];
        this.milliseconds = fromLocal(parts);
    }

    constructor(year: int32, month: int32, day: int32, hours: int32, minutes: int32) {
        const parts: int32[7] = [year, month, day, hours, minutes, 0, 0];
        this.milliseconds = fromLocal(parts);
    }

    constructor(year: int32, month: int32, day: int32, hours: int32, minutes: int32, seconds: int32) {
        const parts: int32[7] = [year, month, day, hours, minutes, seconds, 0];
        this.milliseconds = fromLocal(parts);
    }

    constructor(year: int32, month: int32, day: int32, hours: int32, minutes: int32, seconds: int32, milliseconds: int32) {
        const parts: int32[7] = [year, month, day, hours, minutes, seconds, milliseconds];
        this.milliseconds = fromLocal(parts);
    }

    static now(): int64 {
        return nativeNow();
    }

    static parse(text: string): int64 | null {
        return parse(text);
    }

    static UTC(
        year: int32,
        month: int32,
        day: int32,
        hours: int32,
        minutes: int32,
        seconds: int32,
        milliseconds: int32
    ): int64 | null {
        if (month < 0 || month > 11) return null;
        return millisecondsOf({ year, month: month + 1, day, hours, minutes, seconds, milliseconds });
    }

    getTime(): int64 {
        return this.milliseconds;
    }

    getUTCFullYear(): int32 {
        return momentOf(this.milliseconds).year;
    }

    getUTCMonth(): int32 {
        return momentOf(this.milliseconds).month - 1;
    }

    getUTCDate(): int32 {
        return momentOf(this.milliseconds).day;
    }

    getUTCDay(): int32 {
        const moment = momentOf(this.milliseconds);
        return weekday(daysFrom(moment.year, moment.month, moment.day));
    }

    getUTCHours(): int32 {
        return momentOf(this.milliseconds).hours;
    }

    getUTCMinutes(): int32 {
        return momentOf(this.milliseconds).minutes;
    }

    getUTCSeconds(): int32 {
        return momentOf(this.milliseconds).seconds;
    }

    getUTCMilliseconds(): int32 {
        return momentOf(this.milliseconds).milliseconds;
    }

    getFullYear(): int32 {
        return localOf(this.milliseconds).year;
    }

    getMonth(): int32 {
        return localOf(this.milliseconds).month - 1;
    }

    getDate(): int32 {
        return localOf(this.milliseconds).day;
    }

    getDay(): int32 {
        return localDayOf(this.milliseconds);
    }

    getHours(): int32 {
        return localOf(this.milliseconds).hours;
    }

    getMinutes(): int32 {
        return localOf(this.milliseconds).minutes;
    }

    getSeconds(): int32 {
        return localOf(this.milliseconds).seconds;
    }

    getMilliseconds(): int32 {
        return localOf(this.milliseconds).milliseconds;
    }

    getTimezoneOffset(): int32 {
        return -nativeLocalOffset(this.milliseconds) / 60;
    }

    toISOString(): string {
        return write(this.milliseconds);
    }

    toUTCString(): string {
        return nativeToUTCString(this.milliseconds);
    }

    toString(): string {
        return nativeToString(this.milliseconds);
    }

    toDateString(): string {
        return nativeToDateString(this.milliseconds);
    }

    toTimeString(): string {
        return nativeToTimeString(this.milliseconds);
    }

    toLocaleString(): string {
        return localDate(this.milliseconds, emptyLocales(), new DateTimeFormatOptions(), "both");
    }

    toLocaleString(locales: string): string {
        return localDate(this.milliseconds, oneLocale(locales), new DateTimeFormatOptions(), "both");
    }

    toLocaleString(locales: string, options: DateTimeFormatOptions): string {
        return localDate(this.milliseconds, oneLocale(locales), options, "both");
    }

    toLocaleDateString(): string {
        return localDate(this.milliseconds, emptyLocales(), new DateTimeFormatOptions(), "date");
    }

    toLocaleDateString(locales: string): string {
        return localDate(this.milliseconds, oneLocale(locales), new DateTimeFormatOptions(), "date");
    }

    toLocaleDateString(locales: string, options: DateTimeFormatOptions): string {
        return localDate(this.milliseconds, oneLocale(locales), options, "date");
    }

    toLocaleTimeString(): string {
        return localDate(this.milliseconds, emptyLocales(), new DateTimeFormatOptions(), "time");
    }

    toLocaleTimeString(locales: string): string {
        return localDate(this.milliseconds, oneLocale(locales), new DateTimeFormatOptions(), "time");
    }

    toLocaleTimeString(locales: string, options: DateTimeFormatOptions): string {
        return localDate(this.milliseconds, oneLocale(locales), options, "time");
    }
}
