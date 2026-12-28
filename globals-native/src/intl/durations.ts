import { intl } from "./icu";
import { nativeOptions, nativeSystem } from "./tags";
import { Component, formatDuration } from "./elapsed";
import { selected, IntlPart } from "./values";
import { emptyLocales, oneLocale } from "./options";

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

function validateCalendarUnits(options: DurationFormatOptions): void {
    checkDurationUnit(options.years, "years");
    checkDurationDisplay(options.yearsDisplay, "yearsDisplay");
    checkDurationUnit(options.months, "months");
    checkDurationDisplay(options.monthsDisplay, "monthsDisplay");
    checkDurationUnit(options.weeks, "weeks");
    checkDurationDisplay(options.weeksDisplay, "weeksDisplay");
    checkDurationUnit(options.days, "days");
    checkDurationDisplay(options.daysDisplay, "daysDisplay");
}

function validateClockUnits(options: DurationFormatOptions): void {
    checkDurationUnit(options.hours, "hours");
    checkDurationDisplay(options.hoursDisplay, "hoursDisplay");
    checkDurationUnit(options.minutes, "minutes");
    checkDurationDisplay(options.minutesDisplay, "minutesDisplay");
    checkDurationUnit(options.seconds, "seconds");
    checkDurationDisplay(options.secondsDisplay, "secondsDisplay");
}

function validateSubsecondUnits(options: DurationFormatOptions): void {
    checkDurationUnit(options.milliseconds, "milliseconds");
    checkDurationDisplay(options.millisecondsDisplay, "millisecondsDisplay");
    checkDurationUnit(options.microseconds, "microseconds");
    checkDurationDisplay(options.microsecondsDisplay, "microsecondsDisplay");
    checkDurationUnit(options.nanoseconds, "nanoseconds");
    checkDurationDisplay(options.nanosecondsDisplay, "nanosecondsDisplay");
}

function validateFractionalDigits(options: DurationFormatOptions): void {
    const fractionalDigits = options.fractionalDigits;
    if (fractionalDigits !== null && (fractionalDigits < 0 || fractionalDigits > 9)) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid fractionalDigits option");
    }
}

function validate(options: DurationFormatOptions): void {
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid duration format localeMatcher");
    }
    const style = options.style;
    if (style !== null && style !== "long" && style !== "short"
        && style !== "narrow" && style !== "digital") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid duration format style");
    }
    validateCalendarUnits(options);
    validateClockUnits(options);
    validateSubsecondUnits(options);
    validateFractionalDigits(options);
}

function clock(style: string): boolean {
    return style === "numeric" || style === "2-digit";
}

function nextUnit(previous: string, option: string | null, fallback: string, smaller: boolean): string {
    if (clock(previous)) {
        if (option !== null) throw new Error("ERR_INVALID_ARG_VALUE: Incompatible duration unit styles");
        return smaller ? "numeric" : "2-digit";
    }
    return option ?? fallback;
}

function settings(locales: Slice<string>, o: DurationFormatOptions): DurationFormatResolvedOptions {
    validate(o);
    const locale = selected(locales);
    const id = nativeOptions(intl(), locale, null, o.numberingSystem, null);
    let filled = new DurationFormatOptions();
    filled.numberingSystem = nativeSystem(intl(), id);
    const style = o.style ?? "short";
    const digital = style === "digital";
    const ordinary = digital ? "short" : style;
    const time = digital ? "numeric" : style;
    const shown = digital ? "always" : "auto";
    filled.style = style;
    filled.years = o.years ?? ordinary;
    filled.yearsDisplay = o.yearsDisplay ?? "auto";
    filled.months = o.months ?? ordinary;
    filled.monthsDisplay = o.monthsDisplay ?? "auto";
    filled.weeks = o.weeks ?? ordinary;
    filled.weeksDisplay = o.weeksDisplay ?? "auto";
    filled.days = o.days ?? ordinary;
    filled.daysDisplay = o.daysDisplay ?? "auto";
    const hours = o.hours ?? time;
    const minutes = nextUnit(hours, o.minutes, time, false);
    const seconds = nextUnit(minutes, o.seconds, time, false);
    filled.hours = hours;
    filled.hoursDisplay = o.hoursDisplay ?? shown;
    filled.minutes = minutes;
    filled.minutesDisplay = o.minutesDisplay ?? shown;
    filled.seconds = seconds;
    filled.secondsDisplay = o.secondsDisplay ?? shown;
    const ms = nextUnit(seconds, o.milliseconds, time, true);
    const us = nextUnit(ms, o.microseconds, time, true);
    const ns = nextUnit(us, o.nanoseconds, time, true);
    filled.milliseconds = ms;
    filled.millisecondsDisplay = o.millisecondsDisplay ?? "auto";
    filled.microseconds = us;
    filled.microsecondsDisplay = o.microsecondsDisplay ?? "auto";
    filled.nanoseconds = ns;
    filled.nanosecondsDisplay = o.nanosecondsDisplay ?? "auto";
    if ((clock(ms) && (o.millisecondsDisplay ?? "") === "always")
        || (clock(us) && (o.microsecondsDisplay ?? "") === "always")
        || (clock(ns) && (o.nanosecondsDisplay ?? "") === "always")) {
        throw new Error("ERR_INVALID_ARG_VALUE: Numeric fractions cannot be displayed separately");
    }
    filled.fractionalDigits = o.fractionalDigits;
    return new DurationFormatResolvedOptions(locale, filled);
}


export class DurationFormat {
    private readonly settings: DurationFormatResolvedOptions;

    constructor() {
        const options = new DurationFormatOptions();
        this.settings = settings(emptyLocales(), options);
    }

    constructor(locales: string) {
        const options = new DurationFormatOptions();
        this.settings = settings(oneLocale(locales), options);
    }

    constructor(locales: Slice<string>) {
        const options = new DurationFormatOptions();
        this.settings = settings(locales, options);
    }

    constructor(locales: string, options: DurationFormatOptions) {
        const tags = oneLocale(locales);
        this.settings = settings(tags, options);
    }

    constructor(locales: Slice<string>, options: DurationFormatOptions) {
        this.settings = settings(locales, options);
    }

    format(duration: Duration): string {
        const parts = render(this.settings, duration);
        let result = "";
        for (const part of parts) {
            result = `${result}${part.value}`;
        }
        return result;
    }

    formatToParts(duration: Duration): IntlPart[] {
        return render(this.settings, duration);
    }

    resolvedOptions(): DurationFormatResolvedOptions {
        return copySettings(this.settings);
    }
}

function copySettings(o: DurationFormatResolvedOptions): DurationFormatResolvedOptions {
    let filled = new DurationFormatOptions();
    filled.numberingSystem = o.numberingSystem;
    filled.style = o.style;
    filled.years = o.years;
    filled.yearsDisplay = o.yearsDisplay;
    filled.months = o.months;
    filled.monthsDisplay = o.monthsDisplay;
    filled.weeks = o.weeks;
    filled.weeksDisplay = o.weeksDisplay;
    filled.days = o.days;
    filled.daysDisplay = o.daysDisplay;
    filled.hours = o.hours;
    filled.hoursDisplay = o.hoursDisplay;
    filled.minutes = o.minutes;
    filled.minutesDisplay = o.minutesDisplay;
    filled.seconds = o.seconds;
    filled.secondsDisplay = o.secondsDisplay;
    filled.milliseconds = o.milliseconds;
    filled.millisecondsDisplay = o.millisecondsDisplay;
    filled.microseconds = o.microseconds;
    filled.microsecondsDisplay = o.microsecondsDisplay;
    filled.nanoseconds = o.nanoseconds;
    filled.nanosecondsDisplay = o.nanosecondsDisplay;
    filled.fractionalDigits = o.fractionalDigits;
    return new DurationFormatResolvedOptions(o.locale, filled);
}

function render(o: DurationFormatResolvedOptions, d: Duration): IntlPart[] {
    let inputs: Component[] = [];
    inputs.add(new Component("year", d.years, o.years, o.yearsDisplay));
    inputs.add(new Component("month", d.months, o.months, o.monthsDisplay));
    inputs.add(new Component("week", d.weeks, o.weeks, o.weeksDisplay));
    inputs.add(new Component("day", d.days, o.days, o.daysDisplay));
    inputs.add(new Component("hour", d.hours, o.hours, o.hoursDisplay));
    inputs.add(new Component("minute", d.minutes, o.minutes, o.minutesDisplay));
    inputs.add(new Component("second", d.seconds, o.seconds, o.secondsDisplay));
    inputs.add(new Component("millisecond", d.milliseconds, o.milliseconds, o.millisecondsDisplay));
    inputs.add(new Component("microsecond", d.microseconds, o.microseconds, o.microsecondsDisplay));
    inputs.add(new Component("nanosecond", d.nanoseconds, o.nanoseconds, o.nanosecondsDisplay));
    const id = nativeOptions(intl(), o.locale, null, o.numberingSystem, null);
    return formatDuration(inputs, id, o.locale, o.style, o.fractionalDigits);
}
