import { utcText } from "common:date";
import { Clock, localInstant } from "./date/clock.js";
import { inRange } from "./date/range";
import { daysFrom, Moment, momentOf, millisecondsOf, weekday } from "./date/calendar";
import { localMoment, wallMilliseconds } from "./date/local";
import { parse, write } from "./date/iso";

function instant(value: float64): int64 {
    if (!(value >= -8640000000000000.0 && value <= 8640000000000000.0)) {
        throw new Error("ERR_OUT_OF_RANGE: Date is outside the supported range");
    }
    const milliseconds = int64(value);
    if (float64(milliseconds) !== value) {
        throw new Error("ERR_OUT_OF_RANGE: Invalid millisecond");
    }
    return milliseconds;
}

function nativeLocalOffset(milliseconds: int64): int32 {
    const date = new Clock(float64(milliseconds));
    const difference = date.getDate() - date.getUTCDate();
    const day = difference > 1.0 ? -1.0 : difference < -1.0 ? 1.0 : difference;
    const hour = date.getHours() - date.getUTCHours();
    const minute = date.getMinutes() - date.getUTCMinutes();
    const value = ((day * 24.0 + hour) * 60.0 + minute) * 60.0 + date.getSeconds() - date.getUTCSeconds();
    if (!(value >= -2147483648.0 && value <= 2147483647.0)) {
        throw new Error("ERR_OUT_OF_RANGE: Invalid offset");
    }
    const seconds = int32(value);
    if (float64(seconds) !== value) {
        throw new Error("ERR_OUT_OF_RANGE: Invalid offset");
    }
    return seconds;
}

function localOf(milliseconds: int64): Moment {
    return localMoment(milliseconds, nativeLocalOffset(milliseconds));
}

function localDayOf(milliseconds: int64): int32 {
    const moment = localOf(milliseconds);
    return weekday(daysFrom(moment.year, moment.month, moment.day));
}

function fromLocal(parts: int32[7]): int64 {
    return instant(localInstant(float64(wallMilliseconds(parts))));
}

export class Date {
    private milliseconds: int64;

    constructor() {
        this.milliseconds = instant(Clock.now());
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

    constructor(
        year: int32,
        month: int32,
        day: int32,
        hours: int32,
        minutes: int32,
        seconds: int32,
        milliseconds: int32,
    ) {
        const parts: int32[7] = [year, month, day, hours, minutes, seconds, milliseconds];
        this.milliseconds = fromLocal(parts);
    }

    static now(): int64 {
        return instant(Clock.now());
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
        milliseconds: int32,
    ): int64 | null {
        if (month < 0 || month > 11) {
            return null;
        }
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
        return utcText(this.milliseconds);
    }

    toString(): string {
        return new Clock(float64(this.milliseconds)).toString();
    }

    toDateString(): string {
        return new Clock(float64(this.milliseconds)).toDateString();
    }

    toTimeString(): string {
        return new Clock(float64(this.milliseconds)).toTimeString();
    }
}
