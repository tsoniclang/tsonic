// Owns DateTimeFormat, its options and resolved options over the platform Intl.DateTimeFormat.
import { IntlPart, partsFromNative } from "./parts";
import type { NativeIntlPart } from "./parts";
import { emptyLocales, oneLocale } from "./options";

declare class NativeDateTimeFormat implements ImplicitlyCopyable {
}

export type NativeDateTimeFormatOptions = {
    localeMatcher: string | null,
    timeZone: string | null,
    hour12: boolean | null,
    hourCycle: string | null,
    calendar: string | null,
    numberingSystem: string | null,
    dateStyle: string | null,
    timeStyle: string | null,
    weekday: string | null,
    era: string | null,
    year: string | null,
    month: string | null,
    day: string | null,
    hour: string | null,
    minute: string | null,
    second: string | null,
    fractionalSecondDigits: int32 | null,
    dayPeriod: string | null,
    timeZoneName: string | null,
    formatMatcher: string | null
};

type NativeDateTimeResolved = {
    locale: string,
    calendar: string,
    numberingSystem: string,
    timeZone: string,
    hour12: boolean | null,
    hourCycle: string | null,
    dateStyle: string | null,
    timeStyle: string | null
};

declare function nativeCreateDateTimeFormat(
    locales: Slice<string>,
    options: NativeDateTimeFormatOptions
): NativeDateTimeFormat;
declare function nativeDateTimeFormatFormat(
    formatter: NativeDateTimeFormat,
    milliseconds: int64
): string;
declare function nativeDateTimeFormatFormatToParts(
    formatter: NativeDateTimeFormat,
    milliseconds: int64
): NativeIntlPart[];
declare function nativeDateTimeFormatFormatRange(
    formatter: NativeDateTimeFormat,
    start: int64,
    end: int64
): string;
declare function nativeDateTimeFormatFormatRangeToParts(
    formatter: NativeDateTimeFormat,
    start: int64,
    end: int64
): NativeIntlPart[];
declare function nativeDateTimeFormatResolvedOptions(
    formatter: NativeDateTimeFormat
): NativeDateTimeResolved;

export class DateTimeFormatOptions {
    localeMatcher: string | null;
    timeZone: string | null;
    hour12: boolean | null;
    hourCycle: string | null;
    calendar: string | null;
    numberingSystem: string | null;
    dateStyle: string | null;
    timeStyle: string | null;
    weekday: string | null;
    era: string | null;
    year: string | null;
    month: string | null;
    day: string | null;
    hour: string | null;
    minute: string | null;
    second: string | null;
    fractionalSecondDigits: int32 | null;
    dayPeriod: string | null;
    timeZoneName: string | null;
    formatMatcher: string | null;

    constructor() {
        this.localeMatcher = null;
        this.timeZone = null;
        this.hour12 = null;
        this.hourCycle = null;
        this.calendar = null;
        this.numberingSystem = null;
        this.dateStyle = null;
        this.timeStyle = null;
        this.weekday = null;
        this.era = null;
        this.year = null;
        this.month = null;
        this.day = null;
        this.hour = null;
        this.minute = null;
        this.second = null;
        this.fractionalSecondDigits = null;
        this.dayPeriod = null;
        this.timeZoneName = null;
        this.formatMatcher = null;
    }
}

export class DateTimeResolvedOptions {
    readonly locale: string;
    readonly calendar: string;
    readonly numberingSystem: string;
    readonly timeZone: string;
    readonly hour12: boolean | null;
    readonly hourCycle: string | null;
    readonly dateStyle: string | null;
    readonly timeStyle: string | null;

    constructor(
        locale: string,
        calendar: string,
        numberingSystem: string,
        timeZone: string,
        hour12: boolean | null,
        hourCycle: string | null,
        dateStyle: string | null,
        timeStyle: string | null
    ) {
        this.locale = locale;
        this.calendar = calendar;
        this.numberingSystem = numberingSystem;
        this.timeZone = timeZone;
        this.hour12 = hour12;
        this.hourCycle = hourCycle;
        this.dateStyle = dateStyle;
        this.timeStyle = timeStyle;
    }
}

function checkDateTimeStyle(value: string | null, field: string): void {
    if (value !== null && value !== "full" && value !== "long"
        && value !== "medium" && value !== "short") {
        throw new Error(`ERR_INVALID_ARG_VALUE: Invalid ${field} option`);
    }
}

function checkDateTimeWidth(value: string | null, field: string): void {
    if (value !== null && value !== "long" && value !== "short" && value !== "narrow") {
        throw new Error(`ERR_INVALID_ARG_VALUE: Invalid ${field} option`);
    }
}

function checkNumericField(value: string | null, field: string): void {
    if (value !== null && value !== "numeric" && value !== "2-digit") {
        throw new Error(`ERR_INVALID_ARG_VALUE: Invalid ${field} option`);
    }
}

function validateDateTimeFormatOptions(options: DateTimeFormatOptions): void {
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid date time format localeMatcher");
    }
    const hourCycle = options.hourCycle;
    if (hourCycle !== null && hourCycle !== "h11" && hourCycle !== "h12"
        && hourCycle !== "h23" && hourCycle !== "h24") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid date time format hourCycle");
    }
    checkDateTimeStyle(options.dateStyle, "dateStyle");
    checkDateTimeStyle(options.timeStyle, "timeStyle");
    checkDateTimeWidth(options.weekday, "weekday");
    checkDateTimeWidth(options.era, "era");
    checkNumericField(options.year, "year");
    const month = options.month;
    if (month !== null && month !== "numeric" && month !== "2-digit"
        && month !== "long" && month !== "short" && month !== "narrow") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid month option");
    }
    checkNumericField(options.day, "day");
    checkNumericField(options.hour, "hour");
    checkNumericField(options.minute, "minute");
    checkNumericField(options.second, "second");
    const fractionalSecondDigits = options.fractionalSecondDigits;
    if (fractionalSecondDigits !== null
        && (fractionalSecondDigits < 1 || fractionalSecondDigits > 3)) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid fractionalSecondDigits option");
    }
    const dayPeriod = options.dayPeriod;
    if (dayPeriod !== null && dayPeriod !== "narrow" && dayPeriod !== "short"
        && dayPeriod !== "long") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid dayPeriod option");
    }
    const timeZoneName = options.timeZoneName;
    if (timeZoneName !== null && timeZoneName !== "long" && timeZoneName !== "short"
        && timeZoneName !== "shortOffset" && timeZoneName !== "longOffset"
        && timeZoneName !== "shortGeneric" && timeZoneName !== "longGeneric") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid timeZoneName option");
    }
    const formatMatcher = options.formatMatcher;
    if (formatMatcher !== null && formatMatcher !== "best fit" && formatMatcher !== "basic") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid formatMatcher option");
    }
}

export function dateTimeFormatOptionsOf(
    options: DateTimeFormatOptions | null
): NativeDateTimeFormatOptions {
    if (options === null) {
        return {
            localeMatcher: null,
            timeZone: null,
            hour12: null,
            hourCycle: null,
            calendar: null,
            numberingSystem: null,
            dateStyle: null,
            timeStyle: null,
            weekday: null,
            era: null,
            year: null,
            month: null,
            day: null,
            hour: null,
            minute: null,
            second: null,
            fractionalSecondDigits: null,
            dayPeriod: null,
            timeZoneName: null,
            formatMatcher: null
        };
    }
    validateDateTimeFormatOptions(options);
    return {
        localeMatcher: options.localeMatcher,
        timeZone: options.timeZone,
        hour12: options.hour12,
        hourCycle: options.hourCycle,
        calendar: options.calendar,
        numberingSystem: options.numberingSystem,
        dateStyle: options.dateStyle,
        timeStyle: options.timeStyle,
        weekday: options.weekday,
        era: options.era,
        year: options.year,
        month: options.month,
        day: options.day,
        hour: options.hour,
        minute: options.minute,
        second: options.second,
        fractionalSecondDigits: options.fractionalSecondDigits,
        dayPeriod: options.dayPeriod,
        timeZoneName: options.timeZoneName,
        formatMatcher: options.formatMatcher
    };
}

export class DateTimeFormat {
    private readonly handle: NativeDateTimeFormat;

    constructor() {
        const tags = emptyLocales();
        this.handle = nativeCreateDateTimeFormat(tags, dateTimeFormatOptionsOf(null));
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateDateTimeFormat(tags, dateTimeFormatOptionsOf(null));
    }

    constructor(locales: Slice<string>) {
        this.handle = nativeCreateDateTimeFormat(locales, dateTimeFormatOptionsOf(null));
    }

    constructor(locales: string, options: DateTimeFormatOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateDateTimeFormat(tags, dateTimeFormatOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: DateTimeFormatOptions) {
        this.handle = nativeCreateDateTimeFormat(locales, dateTimeFormatOptionsOf(options));
    }

    format(milliseconds: int64): string {
        return nativeDateTimeFormatFormat(this.handle, milliseconds);
    }

    formatRange(start: int64, end: int64): string {
        return nativeDateTimeFormatFormatRange(this.handle, start, end);
    }

    formatRangeToParts(start: int64, end: int64): IntlPart[] {
        return partsFromNative(nativeDateTimeFormatFormatRangeToParts(this.handle, start, end));
    }

    formatToParts(milliseconds: int64): IntlPart[] {
        return partsFromNative(nativeDateTimeFormatFormatToParts(this.handle, milliseconds));
    }

    resolvedOptions(): DateTimeResolvedOptions {
        const record = nativeDateTimeFormatResolvedOptions(this.handle);
        return new DateTimeResolvedOptions(
            record.locale,
            record.calendar,
            record.numberingSystem,
            record.timeZone,
            record.hour12,
            record.hourCycle,
            record.dateStyle,
            record.timeStyle
        );
    }
}
