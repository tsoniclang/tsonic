import { daysFrom, type Moment, momentOf, weekday } from "./date/calendar";
import { padded } from "./date/iso";
import { inRange } from "./date/range";

function dayName(m: Moment): string {
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return names[uint32(weekday(daysFrom(m.year, m.month, m.day)))];
}

function monthName(month: int32): string {
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return names[uint32(month - 1)];
}

function yearText(year: int32): string {
    return year < 0 ? "-" + padded(-year, 4) : padded(year, 4);
}

export function shortDate(m: Moment): string {
    return dayName(m) + " " + monthName(m.month) + " " + padded(m.day, 2) + " " + yearText(m.year);
}

export function clockText(m: Moment): string {
    return padded(m.hours, 2) + ":" + padded(m.minutes, 2) + ":" + padded(m.seconds, 2);
}

function utc(time: int64, http: boolean): string {
    if (!inRange(time)) {
        throw new Error("ERR_OUT_OF_RANGE: Date is outside the supported range");
    }
    const m = momentOf(time);
    if (http && (m.year < 0 || m.year > 9999)) {
        throw new Error("ERR_OUT_OF_RANGE: HTTP year needs four digits");
    }
    return (
        dayName(m) +
        ", " +
        padded(m.day, 2) +
        " " +
        monthName(m.month) +
        " " +
        yearText(m.year) +
        " " +
        clockText(m) +
        " GMT"
    );
}

export function httpDate(time: int64): string {
    return utc(time, true);
}
export function utcText(time: int64): string {
    return utc(time, false);
}
