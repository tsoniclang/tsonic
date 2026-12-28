import { nativeOptions } from "./tags";
import { repeat } from "./digits";
import { NativeIntl, intl } from "./icu";
import { selected, IntlPart } from "./values";
import { text, parts, NativeParts } from "./parts";
import { emptyLocales, oneLocale } from "./options";

declare class NativeDate implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeFormat(handle: NativeDate, value: int64): NativeParts;
declare function nativeRange(handle: NativeDate, start: int64, end: int64): NativeParts;
declare function nativeCalendar(handle: NativeDate): string;
declare function nativeSystem(handle: NativeDate): string;
declare function nativeZone(handle: NativeDate): string;
declare function nativeCycle(handle: NativeDate): string | null;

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

function checkLocaleMatcher(value: string | null): void {
    if (value !== null && value !== "lookup" && value !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid date time format localeMatcher");
    }
}

function checkHourCycle(value: string | null): void {
    if (value !== null && value !== "h11" && value !== "h12"
        && value !== "h23" && value !== "h24") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid date time format hourCycle");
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

function checkMonth(value: string | null): void {
    if (value !== null && value !== "numeric" && value !== "2-digit"
        && value !== "long" && value !== "short" && value !== "narrow") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid month option");
    }
}

function checkFractionalSecondDigits(value: int32 | null): void {
    if (value !== null && (value < 1 || value > 3)) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid fractionalSecondDigits option");
    }
}

function checkDayPeriod(value: string | null): void {
    if (value !== null && value !== "narrow" && value !== "short"
        && value !== "long") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid dayPeriod option");
    }
}

function checkTimeZoneName(value: string | null): void {
    if (value !== null && value !== "long" && value !== "short"
        && value !== "shortOffset" && value !== "longOffset"
        && value !== "shortGeneric" && value !== "longGeneric") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid timeZoneName option");
    }
}

function checkFormatMatcher(value: string | null): void {
    if (value !== null && value !== "best fit" && value !== "basic") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid formatMatcher option");
    }
}

function validate(options: DateTimeFormatOptions): void {
    checkLocaleMatcher(options.localeMatcher);
    checkHourCycle(options.hourCycle);
    checkDateTimeStyle(options.dateStyle, "dateStyle");
    checkDateTimeStyle(options.timeStyle, "timeStyle");
    checkDateTimeWidth(options.weekday, "weekday");
    checkDateTimeWidth(options.era, "era");
    checkNumericField(options.year, "year");
    checkMonth(options.month);
    checkNumericField(options.day, "day");
    checkNumericField(options.hour, "hour");
    checkNumericField(options.minute, "minute");
    checkNumericField(options.second, "second");
    checkFractionalSecondDigits(options.fractionalSecondDigits);
    checkDayPeriod(options.dayPeriod);
    checkTimeZoneName(options.timeZoneName);
    checkFormatMatcher(options.formatMatcher);
}

declare function nativeStyle(service: NativeIntl, locale: string, zone: owned<string | null>, date: string, time: string): NativeDate;
declare function nativePattern(service: NativeIntl, locale: string, zone: owned<string | null>, skeleton: string): NativeDate;

function token(letter: string, width: string | null): string {
    if (width === null) return "";
    if (width === "2-digit") return repeat(letter, 2);
    if (width === "short") return repeat(letter, 3);
    if (width === "long") return repeat(letter, 4);
    if (width === "narrow") return repeat(letter, 5);
    return letter;
}

function zoneName(name: string | null): string {
    if (name === null) return "";
    if (name === "short") return "z";
    if (name === "long") return "zzzz";
    if (name === "shortOffset") return "O";
    if (name === "longOffset") return "OOOO";
    if (name === "shortGeneric") return "v";
    return "vvvv";
}

function hour(cycle: string | null): string {
    if (cycle === null) return "j";
    if (cycle === "h11") return "K";
    if (cycle === "h12") return "h";
    if (cycle === "h23") return "H";
    return "k";
}

function build(locale: string, o: DateTimeFormatOptions, mode: string, service: NativeIntl): NativeDate {
    const hour12 = o.hour12;
    const cycle = hour12 === null ? o.hourCycle : (hour12 ? "h12" : "h23");
    const id = nativeOptions(service, locale, o.calendar, o.numberingSystem, cycle);
    let date = token("y", o.year) + token("M", o.month) + token("d", o.day) + token("E", o.weekday);
    let time = token(hour(cycle), o.hour) + token("m", o.minute) + token("s", o.second)
        + repeat("S", o.fractionalSecondDigits ?? 0) + token("B", o.dayPeriod);
    const extra = token("G", o.era) + zoneName(o.timeZoneName);
    if (o.dateStyle !== null || o.timeStyle !== null) {
        if ((mode === "time" && o.dateStyle !== null) || (mode === "date" && o.timeStyle !== null)
            || date !== "" || time !== "" || extra !== "") {
            throw new Error("ERR_INVALID_ARG_VALUE: Incompatible date and time options");
        }
        return nativeStyle(service, id, o.timeZone, o.dateStyle ?? "", o.timeStyle ?? "");
    }
    if ((mode === "time" || date === "") && (mode === "date" || time === "")) {
        if (mode !== "time") date = "yMd";
        if (mode === "time" || mode === "both") time = hour(cycle) + "ms";
    }
    return nativePattern(service, id, o.timeZone, date + time + extra);
}

export function localDate(time: int64, locales: Slice<string>, options: DateTimeFormatOptions, mode: string): string {
    const settings = new Settings(locales, options, mode);
    return text(nativeFormat(settings.handle, time));
}

class Settings {
    locale: string;
    dateStyle: string | null;
    timeStyle: string | null;
    handle: NativeDate;

    constructor(locales: Slice<string>, options: DateTimeFormatOptions, mode: string) {
        validate(options);
        this.locale = selected(locales);
        this.dateStyle = options.dateStyle;
        this.timeStyle = options.timeStyle;
        const service: NativeIntl = intl();
        this.handle = build(this.locale, options, mode, service);
    }
}

export class DateTimeFormat {
    private readonly settings: Settings;

    constructor() {
        this.settings = new Settings(emptyLocales(), new DateTimeFormatOptions(), "format");
    }

    constructor(locales: string) {
        this.settings = new Settings(oneLocale(locales), new DateTimeFormatOptions(), "format");
    }

    constructor(locales: Slice<string>) {
        this.settings = new Settings(locales, new DateTimeFormatOptions(), "format");
    }

    constructor(locales: string, options: DateTimeFormatOptions) {
        this.settings = new Settings(oneLocale(locales), options, "format");
    }

    constructor(locales: Slice<string>, options: DateTimeFormatOptions) {
        this.settings = new Settings(locales, options, "format");
    }

    format(milliseconds: int64): string {
        return text(nativeFormat(this.settings.handle, milliseconds));
    }

    formatRange(start: int64, end: int64): string {
        return text(nativeRange(this.settings.handle, start, end));
    }

    formatRangeToParts(start: int64, end: int64): IntlPart[] {
        return parts(nativeRange(this.settings.handle, start, end));
    }

    formatToParts(milliseconds: int64): IntlPart[] {
        return parts(nativeFormat(this.settings.handle, milliseconds));
    }

    resolvedOptions(): DateTimeResolvedOptions {
        const hourCycle = nativeCycle(this.settings.handle);
        let hour12: boolean | null = null;
        if (hourCycle !== null) {
            if (hourCycle === "h11" || hourCycle === "h12") {
                hour12 = true;
            } else {
                hour12 = false;
            }
        }
        return new DateTimeResolvedOptions(
            this.settings.locale,
            nativeCalendar(this.settings.handle),
            nativeSystem(this.settings.handle),
            nativeZone(this.settings.handle),
            hour12,
            hourCycle,
            this.settings.dateStyle,
            this.settings.timeStyle
        );
    }
}
