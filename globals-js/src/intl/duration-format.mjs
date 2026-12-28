// Owns the JavaScript natives for DurationFormat over the platform Intl.DurationFormat.
import {
    checkedLocaleTags,
    invalidValueFailure,
    partsToRecords,
    platformOptions
} from "./options.mjs";

function durationRecord(record) {
    const duration = {};
    if (record.years !== null) duration.years = Number(record.years);
    if (record.months !== null) duration.months = Number(record.months);
    if (record.weeks !== null) duration.weeks = Number(record.weeks);
    if (record.days !== null) duration.days = Number(record.days);
    if (record.hours !== null) duration.hours = Number(record.hours);
    if (record.minutes !== null) duration.minutes = Number(record.minutes);
    if (record.seconds !== null) duration.seconds = Number(record.seconds);
    if (record.milliseconds !== null) duration.milliseconds = Number(record.milliseconds);
    if (record.microseconds !== null) duration.microseconds = Number(record.microseconds);
    if (record.nanoseconds !== null) duration.nanoseconds = Number(record.nanoseconds);
    return duration;
}

export function nativeCreateDurationFormat(locales, options) {
    const tags = checkedLocaleTags(locales);
    try {
        return new Intl.DurationFormat(tags, platformOptions(options));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDurationFormatFormat(formatter, duration) {
    try {
        return formatter.format(durationRecord(duration));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDurationFormatFormatToParts(formatter, duration) {
    try {
        return partsToRecords(formatter.formatToParts(durationRecord(duration)));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDurationFormatResolvedOptions(formatter) {
    const resolved = formatter.resolvedOptions();
    return {
        locale: resolved.locale,
        numberingSystem: resolved.numberingSystem,
        style: resolved.style,
        years: resolved.years,
        yearsDisplay: resolved.yearsDisplay,
        months: resolved.months,
        monthsDisplay: resolved.monthsDisplay,
        weeks: resolved.weeks,
        weeksDisplay: resolved.weeksDisplay,
        days: resolved.days,
        daysDisplay: resolved.daysDisplay,
        hours: resolved.hours,
        hoursDisplay: resolved.hoursDisplay,
        minutes: resolved.minutes,
        minutesDisplay: resolved.minutesDisplay,
        seconds: resolved.seconds,
        secondsDisplay: resolved.secondsDisplay,
        milliseconds: resolved.milliseconds,
        millisecondsDisplay: resolved.millisecondsDisplay,
        microseconds: resolved.microseconds,
        microsecondsDisplay: resolved.microsecondsDisplay,
        nanoseconds: resolved.nanoseconds,
        nanosecondsDisplay: resolved.nanosecondsDisplay,
        fractionalDigits: resolved.fractionalDigits === undefined
            ? null : resolved.fractionalDigits
    };
}
