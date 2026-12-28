// Owns Duration, DurationFormat, options and resolved options over the platform Intl.DurationFormat.
import { IntlPart, partsFromNative } from "./parts";
import type { NativeIntlPart } from "./parts";
import { emptyLocales, oneLocale } from "./options";

declare class NativeDurationFormat implements ImplicitlyCopyable {
}

type NativeDuration = {
    years: int64 | null,
    months: int64 | null,
    weeks: int64 | null,
    days: int64 | null,
    hours: int64 | null,
    minutes: int64 | null,
    seconds: int64 | null,
    milliseconds: int64 | null,
    microseconds: int64 | null,
    nanoseconds: int64 | null
};

type NativeDurationFormatOptions = {
    localeMatcher: string | null,
    numberingSystem: string | null,
    style: string | null,
    years: string | null,
    yearsDisplay: string | null,
    months: string | null,
    monthsDisplay: string | null,
    weeks: string | null,
    weeksDisplay: string | null,
    days: string | null,
    daysDisplay: string | null,
    hours: string | null,
    hoursDisplay: string | null,
    minutes: string | null,
    minutesDisplay: string | null,
    seconds: string | null,
    secondsDisplay: string | null,
    milliseconds: string | null,
    millisecondsDisplay: string | null,
    microseconds: string | null,
    microsecondsDisplay: string | null,
    nanoseconds: string | null,
    nanosecondsDisplay: string | null,
    fractionalDigits: int32 | null
};

type NativeDurationResolved = {
    locale: string,
    numberingSystem: string,
    style: string,
    years: string,
    yearsDisplay: string,
    months: string,
    monthsDisplay: string,
    weeks: string,
    weeksDisplay: string,
    days: string,
    daysDisplay: string,
    hours: string,
    hoursDisplay: string,
    minutes: string,
    minutesDisplay: string,
    seconds: string,
    secondsDisplay: string,
    milliseconds: string,
    millisecondsDisplay: string,
    microseconds: string,
    microsecondsDisplay: string,
    nanoseconds: string,
    nanosecondsDisplay: string,
    fractionalDigits: int32 | null
};

declare function nativeCreateDurationFormat(
    locales: Slice<string>,
    options: NativeDurationFormatOptions
): NativeDurationFormat;
declare function nativeDurationFormatFormat(
    formatter: NativeDurationFormat,
    duration: NativeDuration
): string;
declare function nativeDurationFormatFormatToParts(
    formatter: NativeDurationFormat,
    duration: NativeDuration
): NativeIntlPart[];
declare function nativeDurationFormatResolvedOptions(
    formatter: NativeDurationFormat
): NativeDurationResolved;

export class Duration {
    years: int64 | null;
    months: int64 | null;
    weeks: int64 | null;
    days: int64 | null;
    hours: int64 | null;
    minutes: int64 | null;
    seconds: int64 | null;
    milliseconds: int64 | null;
    microseconds: int64 | null;
    nanoseconds: int64 | null;

    constructor() {
        this.years = null;
        this.months = null;
        this.weeks = null;
        this.days = null;
        this.hours = null;
        this.minutes = null;
        this.seconds = null;
        this.milliseconds = null;
        this.microseconds = null;
        this.nanoseconds = null;
    }
}

export class DurationFormatOptions {
    localeMatcher: string | null;
    numberingSystem: string | null;
    style: string | null;
    years: string | null;
    yearsDisplay: string | null;
    months: string | null;
    monthsDisplay: string | null;
    weeks: string | null;
    weeksDisplay: string | null;
    days: string | null;
    daysDisplay: string | null;
    hours: string | null;
    hoursDisplay: string | null;
    minutes: string | null;
    minutesDisplay: string | null;
    seconds: string | null;
    secondsDisplay: string | null;
    milliseconds: string | null;
    millisecondsDisplay: string | null;
    microseconds: string | null;
    microsecondsDisplay: string | null;
    nanoseconds: string | null;
    nanosecondsDisplay: string | null;
    fractionalDigits: int32 | null;

    constructor() {
        this.localeMatcher = null;
        this.numberingSystem = null;
        this.style = null;
        this.years = null;
        this.yearsDisplay = null;
        this.months = null;
        this.monthsDisplay = null;
        this.weeks = null;
        this.weeksDisplay = null;
        this.days = null;
        this.daysDisplay = null;
        this.hours = null;
        this.hoursDisplay = null;
        this.minutes = null;
        this.minutesDisplay = null;
        this.seconds = null;
        this.secondsDisplay = null;
        this.milliseconds = null;
        this.millisecondsDisplay = null;
        this.microseconds = null;
        this.microsecondsDisplay = null;
        this.nanoseconds = null;
        this.nanosecondsDisplay = null;
        this.fractionalDigits = null;
    }
}

function requiredResolved(value: string | null, field: string): string {
    if (value === null) {
        throw new Error(`ERR_INVALID_ARG_VALUE: ${field} is required`);
    }
    return value;
}

export class DurationFormatResolvedOptions {
    readonly locale: string;
    readonly numberingSystem: string;
    readonly style: string;
    readonly years: string;
    readonly yearsDisplay: string;
    readonly months: string;
    readonly monthsDisplay: string;
    readonly weeks: string;
    readonly weeksDisplay: string;
    readonly days: string;
    readonly daysDisplay: string;
    readonly hours: string;
    readonly hoursDisplay: string;
    readonly minutes: string;
    readonly minutesDisplay: string;
    readonly seconds: string;
    readonly secondsDisplay: string;
    readonly milliseconds: string;
    readonly millisecondsDisplay: string;
    readonly microseconds: string;
    readonly microsecondsDisplay: string;
    readonly nanoseconds: string;
    readonly nanosecondsDisplay: string;
    readonly fractionalDigits: int32 | null;

    constructor(locale: string, options: DurationFormatOptions) {
        this.locale = locale;
        this.numberingSystem = requiredResolved(options.numberingSystem, "numberingSystem");
        this.style = requiredResolved(options.style, "style");
        this.years = requiredResolved(options.years, "years");
        this.yearsDisplay = requiredResolved(options.yearsDisplay, "yearsDisplay");
        this.months = requiredResolved(options.months, "months");
        this.monthsDisplay = requiredResolved(options.monthsDisplay, "monthsDisplay");
        this.weeks = requiredResolved(options.weeks, "weeks");
        this.weeksDisplay = requiredResolved(options.weeksDisplay, "weeksDisplay");
        this.days = requiredResolved(options.days, "days");
        this.daysDisplay = requiredResolved(options.daysDisplay, "daysDisplay");
        this.hours = requiredResolved(options.hours, "hours");
        this.hoursDisplay = requiredResolved(options.hoursDisplay, "hoursDisplay");
        this.minutes = requiredResolved(options.minutes, "minutes");
        this.minutesDisplay = requiredResolved(options.minutesDisplay, "minutesDisplay");
        this.seconds = requiredResolved(options.seconds, "seconds");
        this.secondsDisplay = requiredResolved(options.secondsDisplay, "secondsDisplay");
        this.milliseconds = requiredResolved(options.milliseconds, "milliseconds");
        this.millisecondsDisplay = requiredResolved(
            options.millisecondsDisplay,
            "millisecondsDisplay"
        );
        this.microseconds = requiredResolved(options.microseconds, "microseconds");
        this.microsecondsDisplay = requiredResolved(
            options.microsecondsDisplay,
            "microsecondsDisplay"
        );
        this.nanoseconds = requiredResolved(options.nanoseconds, "nanoseconds");
        this.nanosecondsDisplay = requiredResolved(
            options.nanosecondsDisplay,
            "nanosecondsDisplay"
        );
        this.fractionalDigits = options.fractionalDigits;
    }
}

function checkDurationUnit(value: string | null, field: string): void {
    if (value !== null && value !== "long" && value !== "short" && value !== "narrow") {
        throw new Error(`ERR_INVALID_ARG_VALUE: Invalid ${field} option`);
    }
}

function checkDurationDisplay(value: string | null, field: string): void {
    if (value !== null && value !== "auto" && value !== "always") {
        throw new Error(`ERR_INVALID_ARG_VALUE: Invalid ${field} option`);
    }
}

function validateDurationFormatOptions(options: DurationFormatOptions): void {
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid duration format localeMatcher");
    }
    const style = options.style;
    if (style !== null && style !== "long" && style !== "short"
        && style !== "narrow" && style !== "digital") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid duration format style");
    }
    checkDurationUnit(options.years, "years");
    checkDurationDisplay(options.yearsDisplay, "yearsDisplay");
    checkDurationUnit(options.months, "months");
    checkDurationDisplay(options.monthsDisplay, "monthsDisplay");
    checkDurationUnit(options.weeks, "weeks");
    checkDurationDisplay(options.weeksDisplay, "weeksDisplay");
    checkDurationUnit(options.days, "days");
    checkDurationDisplay(options.daysDisplay, "daysDisplay");
    checkDurationUnit(options.hours, "hours");
    checkDurationDisplay(options.hoursDisplay, "hoursDisplay");
    checkDurationUnit(options.minutes, "minutes");
    checkDurationDisplay(options.minutesDisplay, "minutesDisplay");
    checkDurationUnit(options.seconds, "seconds");
    checkDurationDisplay(options.secondsDisplay, "secondsDisplay");
    checkDurationUnit(options.milliseconds, "milliseconds");
    checkDurationDisplay(options.millisecondsDisplay, "millisecondsDisplay");
    checkDurationUnit(options.microseconds, "microseconds");
    checkDurationDisplay(options.microsecondsDisplay, "microsecondsDisplay");
    checkDurationUnit(options.nanoseconds, "nanoseconds");
    checkDurationDisplay(options.nanosecondsDisplay, "nanosecondsDisplay");
    const fractionalDigits = options.fractionalDigits;
    if (fractionalDigits !== null && (fractionalDigits < 0 || fractionalDigits > 9)) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid fractionalDigits option");
    }
}

function durationFormatOptionsOf(
    options: DurationFormatOptions | null
): NativeDurationFormatOptions {
    if (options === null) {
        return {
            localeMatcher: null,
            numberingSystem: null,
            style: null,
            years: null,
            yearsDisplay: null,
            months: null,
            monthsDisplay: null,
            weeks: null,
            weeksDisplay: null,
            days: null,
            daysDisplay: null,
            hours: null,
            hoursDisplay: null,
            minutes: null,
            minutesDisplay: null,
            seconds: null,
            secondsDisplay: null,
            milliseconds: null,
            millisecondsDisplay: null,
            microseconds: null,
            microsecondsDisplay: null,
            nanoseconds: null,
            nanosecondsDisplay: null,
            fractionalDigits: null
        };
    }
    validateDurationFormatOptions(options);
    return {
        localeMatcher: options.localeMatcher,
        numberingSystem: options.numberingSystem,
        style: options.style,
        years: options.years,
        yearsDisplay: options.yearsDisplay,
        months: options.months,
        monthsDisplay: options.monthsDisplay,
        weeks: options.weeks,
        weeksDisplay: options.weeksDisplay,
        days: options.days,
        daysDisplay: options.daysDisplay,
        hours: options.hours,
        hoursDisplay: options.hoursDisplay,
        minutes: options.minutes,
        minutesDisplay: options.minutesDisplay,
        seconds: options.seconds,
        secondsDisplay: options.secondsDisplay,
        milliseconds: options.milliseconds,
        millisecondsDisplay: options.millisecondsDisplay,
        microseconds: options.microseconds,
        microsecondsDisplay: options.microsecondsDisplay,
        nanoseconds: options.nanoseconds,
        nanosecondsDisplay: options.nanosecondsDisplay,
        fractionalDigits: options.fractionalDigits
    };
}

function safeDurationPart(value: int64 | null, field: string): int64 | null {
    if (value === null) return null;
    const limit: int64 = 9_007_199_254_740_991;
    if (value < -limit || value > limit) {
        throw new Error(`ERR_INVALID_ARG_VALUE: ${field} must be a safe integer`);
    }
    return value;
}

function durationOf(duration: Duration): NativeDuration {
    const years = safeDurationPart(duration.years, "years");
    const months = safeDurationPart(duration.months, "months");
    const weeks = safeDurationPart(duration.weeks, "weeks");
    const days = safeDurationPart(duration.days, "days");
    const hours = safeDurationPart(duration.hours, "hours");
    const minutes = safeDurationPart(duration.minutes, "minutes");
    const seconds = safeDurationPart(duration.seconds, "seconds");
    const milliseconds = safeDurationPart(duration.milliseconds, "milliseconds");
    const microseconds = safeDurationPart(duration.microseconds, "microseconds");
    const nanoseconds = safeDurationPart(duration.nanoseconds, "nanoseconds");
    let parts: int64[] = [];
    if (years !== null) parts.add(years);
    if (months !== null) parts.add(months);
    if (weeks !== null) parts.add(weeks);
    if (days !== null) parts.add(days);
    if (hours !== null) parts.add(hours);
    if (minutes !== null) parts.add(minutes);
    if (seconds !== null) parts.add(seconds);
    if (milliseconds !== null) parts.add(milliseconds);
    if (microseconds !== null) parts.add(microseconds);
    if (nanoseconds !== null) parts.add(nanoseconds);
    if (parts.count === 0) {
        throw new Error("ERR_INVALID_ARG_VALUE: at least one duration part is required");
    }
    let positive = false;
    let negative = false;
    for (const part of parts) {
        if (part > 0) positive = true;
        if (part < 0) negative = true;
    }
    if (positive && negative) {
        throw new Error("ERR_INVALID_ARG_VALUE: all nonzero duration parts must have the same sign");
    }
    return {
        years: years,
        months: months,
        weeks: weeks,
        days: days,
        hours: hours,
        minutes: minutes,
        seconds: seconds,
        milliseconds: milliseconds,
        microseconds: microseconds,
        nanoseconds: nanoseconds
    };
}

export class DurationFormat {
    private readonly handle: NativeDurationFormat;

    constructor() {
        const tags = emptyLocales();
        this.handle = nativeCreateDurationFormat(tags, durationFormatOptionsOf(null));
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateDurationFormat(tags, durationFormatOptionsOf(null));
    }

    constructor(locales: Slice<string>) {
        this.handle = nativeCreateDurationFormat(locales, durationFormatOptionsOf(null));
    }

    constructor(locales: string, options: DurationFormatOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateDurationFormat(tags, durationFormatOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: DurationFormatOptions) {
        this.handle = nativeCreateDurationFormat(locales, durationFormatOptionsOf(options));
    }

    format(duration: Duration): string {
        const record = durationOf(duration);
        return nativeDurationFormatFormat(this.handle, record);
    }

    formatToParts(duration: Duration): IntlPart[] {
        const record = durationOf(duration);
        return partsFromNative(nativeDurationFormatFormatToParts(this.handle, record));
    }

    resolvedOptions(): DurationFormatResolvedOptions {
        const record = nativeDurationFormatResolvedOptions(this.handle);
        let options = new DurationFormatOptions();
        options.numberingSystem = record.numberingSystem;
        options.style = record.style;
        options.years = record.years;
        options.yearsDisplay = record.yearsDisplay;
        options.months = record.months;
        options.monthsDisplay = record.monthsDisplay;
        options.weeks = record.weeks;
        options.weeksDisplay = record.weeksDisplay;
        options.days = record.days;
        options.daysDisplay = record.daysDisplay;
        options.hours = record.hours;
        options.hoursDisplay = record.hoursDisplay;
        options.minutes = record.minutes;
        options.minutesDisplay = record.minutesDisplay;
        options.seconds = record.seconds;
        options.secondsDisplay = record.secondsDisplay;
        options.milliseconds = record.milliseconds;
        options.millisecondsDisplay = record.millisecondsDisplay;
        options.microseconds = record.microseconds;
        options.microsecondsDisplay = record.microsecondsDisplay;
        options.nanoseconds = record.nanoseconds;
        options.nanosecondsDisplay = record.nanosecondsDisplay;
        options.fractionalDigits = record.fractionalDigits;
        return new DurationFormatResolvedOptions(record.locale, options);
    }
}
