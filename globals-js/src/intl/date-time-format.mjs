// Owns the JavaScript natives for DateTimeFormat over the platform Intl.DateTimeFormat.
import {
    checkedLocaleTags,
    invalidValueFailure,
    partsToRecords,
    platformOptions
} from "./options.mjs";

export function nativeCreateDateTimeFormat(locales, options) {
    const tags = checkedLocaleTags(locales);
    try {
        return new Intl.DateTimeFormat(tags, platformOptions(options));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDateTimeFormatFormat(formatter, milliseconds) {
    try {
        return formatter.format(Number(milliseconds));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDateTimeFormatFormatToParts(formatter, milliseconds) {
    try {
        return partsToRecords(formatter.formatToParts(Number(milliseconds)));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDateTimeFormatFormatRange(formatter, start, end) {
    try {
        return formatter.formatRange(Number(start), Number(end));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDateTimeFormatFormatRangeToParts(formatter, start, end) {
    try {
        return partsToRecords(formatter.formatRangeToParts(Number(start), Number(end)));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDateTimeFormatResolvedOptions(formatter) {
    const resolved = formatter.resolvedOptions();
    return {
        locale: resolved.locale,
        calendar: resolved.calendar,
        numberingSystem: resolved.numberingSystem,
        timeZone: resolved.timeZone,
        hour12: resolved.hour12 ?? null,
        hourCycle: resolved.hourCycle ?? null,
        dateStyle: resolved.dateStyle ?? null,
        timeStyle: resolved.timeStyle ?? null
    };
}
