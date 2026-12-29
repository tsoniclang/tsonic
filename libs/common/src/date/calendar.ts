// Gregorian calendar days and moments for Date.

import { inRange, safeDay } from "./range";

function isLeapYear(year: int32): boolean {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function floorDiv(a: int64, b: int64): int64 {
    const q = a / b;
    const r = a % b;
    if (r !== 0 && a < 0) {
        return q - 1;
    }
    return q;
}

function floorMod64(a: int64, b: int64): int64 {
    const q = floorDiv(a, b);
    return a - q * b;
}

function daysInMonth(year: int32, month: int32): int32 {
    if (month === 2) {
        if (isLeapYear(year)) {
            return 29;
        }
        return 28;
    }
    if (month === 4 || month === 6 || month === 9 || month === 11) {
        return 30;
    }
    return 31;
}

export function daysFrom(year: int32, month: int32, day: int32): int64 {
    let y: int64 = int64(year);
    const m: int64 = int64(month);
    const d: int64 = int64(day);
    if (m <= 2) {
        y -= 1;
    }
    const era = floorDiv(y, 400);
    const yoe = y - era * 400;
    let mp = m + 9;
    if (m > 2) {
        mp = m - 3;
    }
    const doy = (153 * mp + 2) / 5 + d - 1;
    const doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return era * 146097 + doe - 719468;
}

export function weekday(days: int64): int32 {
    return int32(floorMod64(days + 4, 7));
}

export type Moment = {
    year: int32;
    month: int32;
    day: int32;
    hours: int32;
    minutes: int32;
    seconds: int32;
    milliseconds: int32;
};

export function momentOf(milliseconds: int64): Moment {
    const days = floorDiv(milliseconds, 86_400_000);
    const dayMs = milliseconds - days * 86_400_000;
    const hourValue = dayMs / 3_600_000;
    const afterHours = dayMs - hourValue * 3_600_000;
    const minuteValue = afterHours / 60_000;
    const afterMinutes = afterHours - minuteValue * 60_000;
    const secondValue = afterMinutes / 1_000;
    const milliValue = afterMinutes - secondValue * 1_000;
    const z = days + 719468;
    const era = floorDiv(z, 146097);
    const doe = z - era * 146097;
    const yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    const y0 = yoe + era * 400;
    const doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    const mp = (5 * doy + 2) / 153;
    const dayValue = doy - (153 * mp + 2) / 5 + 1;
    let monthValue = mp + 3;
    if (mp >= 10) {
        monthValue = mp - 9;
    }
    let yearValue = y0;
    if (monthValue <= 2) {
        yearValue += 1;
    }
    return {
        year: int32(yearValue),
        month: int32(monthValue),
        day: int32(dayValue),
        hours: int32(hourValue),
        minutes: int32(minuteValue),
        seconds: int32(secondValue),
        milliseconds: int32(milliValue),
    };
}

// Validate the wall day before multiplication, then apply any zone offset.
export function localMilliseconds(moment: Moment): int64 | null {
    if (moment.month < 1 || moment.month > 12) {
        return null;
    }
    if (moment.day < 1 || moment.day > daysInMonth(moment.year, moment.month)) {
        return null;
    }
    if (moment.hours < 0 || moment.hours > 23) {
        return null;
    }
    if (moment.minutes < 0 || moment.minutes > 59) {
        return null;
    }
    if (moment.seconds < 0 || moment.seconds > 59) {
        return null;
    }
    if (moment.milliseconds < 0 || moment.milliseconds > 999) {
        return null;
    }
    const days = daysFrom(moment.year, moment.month, moment.day);
    if (!safeDay(days)) {
        return null;
    }
    const hoursMs = int64(moment.hours) * 3_600_000;
    const minutesMs = int64(moment.minutes) * 60_000;
    const secondsMs = int64(moment.seconds) * 1_000;
    return days * 86_400_000 + hoursMs + minutesMs + secondsMs + int64(moment.milliseconds);
}

// The same for a moment in UTC with any year.
export function millisecondsOf(moment: Moment): int64 | null {
    const total = localMilliseconds(moment);
    return total !== null && inRange(total) ? total : null;
}
