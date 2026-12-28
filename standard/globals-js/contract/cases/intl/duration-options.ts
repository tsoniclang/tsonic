import { Duration, DurationFormat, DurationFormatOptions, DurationFormatResolvedOptions } from "js:intl";
import { console } from "js:globals";

function expectText(actual: string, expected: string, label: string): void {
    if (actual !== expected) throw new Error(label);
}
function expectNullable(actual: string | null, expected: string, label: string): void {
    if ((actual ?? "") !== expected) throw new Error(label);
}
function expectInt(actual: int64 | null, expected: int64, label: string): void {
    if ((actual ?? 0) !== expected) throw new Error(label);
}

function checkOptionDefaults(): void {
    const o = new DurationFormatOptions();
    if (o.localeMatcher !== null || o.numberingSystem !== null || o.style !== null || o.years !== null || o.yearsDisplay !== null
        || o.months !== null || o.monthsDisplay !== null || o.weeks !== null || o.weeksDisplay !== null
        || o.days !== null || o.daysDisplay !== null || o.hours !== null || o.hoursDisplay !== null
        || o.minutes !== null || o.minutesDisplay !== null || o.seconds !== null || o.secondsDisplay !== null
        || o.milliseconds !== null || o.millisecondsDisplay !== null || o.microseconds !== null || o.microsecondsDisplay !== null
        || o.nanoseconds !== null || o.nanosecondsDisplay !== null || o.fractionalDigits !== null) throw new Error("DurationFormatOptions defaults");
}

function checkDefaultResolved(r: DurationFormatResolvedOptions): void {
    expectText(r.locale, "en-US", "locale");
    expectText(r.numberingSystem, "latn", "numberingSystem");
    expectText(r.style, "short", "style");
    if (r.years !== "short" || r.yearsDisplay !== "auto" || r.months !== "short" || r.monthsDisplay !== "auto" || r.weeks !== "short" || r.weeksDisplay !== "auto"
        || r.days !== "short" || r.daysDisplay !== "auto" || r.hours !== "short" || r.hoursDisplay !== "auto" || r.minutes !== "short" || r.minutesDisplay !== "auto"
        || r.seconds !== "short" || r.secondsDisplay !== "auto" || r.milliseconds !== "short" || r.millisecondsDisplay !== "auto"
        || r.microseconds !== "short" || r.microsecondsDisplay !== "auto" || r.nanoseconds !== "short" || r.nanosecondsDisplay !== "auto" || r.fractionalDigits !== null) throw new Error("default resolved fields");
}

function checkSuppliedResolved(r: DurationFormatResolvedOptions): void {
    expectText(r.locale, "en-US", "supplied locale");
    expectText(r.numberingSystem, "latn", "supplied numberingSystem");
    expectText(r.style, "long", "supplied style");
    if (r.years !== "long" || r.yearsDisplay !== "always" || r.months !== "short" || r.monthsDisplay !== "auto" || r.weeks !== "narrow" || r.weeksDisplay !== "always"
        || r.days !== "long" || r.daysDisplay !== "always" || r.hours !== "short" || r.hoursDisplay !== "auto" || r.minutes !== "long" || r.minutesDisplay !== "always"
        || r.seconds !== "narrow" || r.secondsDisplay !== "auto" || r.milliseconds !== "short" || r.millisecondsDisplay !== "always"
        || r.microseconds !== "long" || r.microsecondsDisplay !== "auto" || r.nanoseconds !== "narrow" || r.nanosecondsDisplay !== "always" || r.fractionalDigits !== null) throw new Error("supplied resolved fields");
}

function checkSupplied(): void {
    let o = new DurationFormatOptions();
    o.localeMatcher = "best fit";
    o.numberingSystem = "latn"; o.style = "long";
    o.years = "long"; o.yearsDisplay = "always"; o.months = "short"; o.monthsDisplay = "auto";
    o.weeks = "narrow"; o.weeksDisplay = "always"; o.days = "long"; o.daysDisplay = "always";
    o.hours = "short"; o.hoursDisplay = "auto"; o.minutes = "long"; o.minutesDisplay = "always";
    o.seconds = "narrow"; o.secondsDisplay = "auto"; o.milliseconds = "short"; o.millisecondsDisplay = "always";
    o.microseconds = "long"; o.microsecondsDisplay = "auto"; o.nanoseconds = "narrow"; o.nanosecondsDisplay = "always";
    expectNullable(o.localeMatcher, "best fit", "supplied option localeMatcher");
    const f = new DurationFormat("en-US", o);
    checkSuppliedResolved(f.resolvedOptions());
}

function checkDefaultConstructors(): void {
    let sample = new Duration(); sample.hours = 1; sample.minutes = 2; sample.seconds = 3;
    const en = new DurationFormat("en-US");
    checkDefaultResolved(en.resolvedOptions());
    expectText(en.format(sample), "1 hr, 2 min, 3 sec", "default format");
    const unspecified = new DurationFormat();
    const r = unspecified.resolvedOptions();
    if (r.locale === "") throw new Error("unspecified locale");
    expectText(r.style, "short", "unspecified style");
    const echo = new DurationFormat(r.locale);
    expectText(unspecified.format(sample), echo.format(sample), "unspecified format");
    let tags: string[] = []; tags.add("en-US");
    const bySlice = new DurationFormat(tags);
    expectText(bySlice.resolvedOptions().locale, "en-US", "slice locale");
    expectText(bySlice.format(sample), "1 hr, 2 min, 3 sec", "slice format");
    let digital = new DurationFormatOptions(); digital.style = "digital";
    const byString = new DurationFormat("en-US", digital);
    expectText(byString.resolvedOptions().style, "digital", "string options style");
    expectText(byString.format(sample), "1:02:03", "string options format");
    const bySliceOptions = new DurationFormat(tags, digital);
    const sliceResolved = bySliceOptions.resolvedOptions();
    expectText(sliceResolved.locale, "en-US", "slice options locale");
    expectText(bySliceOptions.format(sample), "1:02:03", "slice options format");
}

function checkRoundTrip(s: DurationFormatResolvedOptions): void {
    let o = new DurationFormatOptions();
    o.numberingSystem = s.numberingSystem; o.style = s.style; o.years = s.years; o.yearsDisplay = s.yearsDisplay;
    o.months = s.months; o.monthsDisplay = s.monthsDisplay; o.weeks = s.weeks; o.weeksDisplay = s.weeksDisplay;
    o.days = s.days; o.daysDisplay = s.daysDisplay; o.hours = s.hours; o.hoursDisplay = s.hoursDisplay;
    o.minutes = s.minutes; o.minutesDisplay = s.minutesDisplay; o.seconds = s.seconds; o.secondsDisplay = s.secondsDisplay;
    o.milliseconds = s.milliseconds; o.millisecondsDisplay = s.millisecondsDisplay; o.microseconds = s.microseconds; o.microsecondsDisplay = s.microsecondsDisplay;
    o.nanoseconds = s.nanoseconds; o.nanosecondsDisplay = s.nanosecondsDisplay; o.fractionalDigits = s.fractionalDigits;
    const c = new DurationFormatResolvedOptions(s.locale, o);
    expectText(c.locale, s.locale, "record locale");
    if (c.numberingSystem !== s.numberingSystem || c.style !== s.style || c.years !== s.years || c.yearsDisplay !== s.yearsDisplay
        || c.months !== s.months || c.monthsDisplay !== s.monthsDisplay || c.weeks !== s.weeks || c.weeksDisplay !== s.weeksDisplay
        || c.days !== s.days || c.daysDisplay !== s.daysDisplay || c.hours !== s.hours || c.hoursDisplay !== s.hoursDisplay
        || c.minutes !== s.minutes || c.minutesDisplay !== s.minutesDisplay || c.seconds !== s.seconds || c.secondsDisplay !== s.secondsDisplay
        || c.milliseconds !== s.milliseconds || c.millisecondsDisplay !== s.millisecondsDisplay || c.microseconds !== s.microseconds || c.microsecondsDisplay !== s.microsecondsDisplay
        || c.nanoseconds !== s.nanoseconds || c.nanosecondsDisplay !== s.nanosecondsDisplay || (c.fractionalDigits ?? -1) !== (s.fractionalDigits ?? -1)) throw new Error("record fields");
}

function checkFractional(): void {
    let sample = new Duration(); sample.hours = 1; sample.minutes = 2; sample.seconds = 3;
    let o = new DurationFormatOptions(); o.style = "digital"; o.fractionalDigits = 2;
    const f = new DurationFormat("en-US", o);
    const r = f.resolvedOptions();
    expectText(r.style, "digital", "fractional style");
    if ((r.fractionalDigits ?? -1) !== 2) throw new Error("fractional digits");
    const text = f.format(sample);
    if (text !== "1:02:03.00") throw new Error("fractional format");
    const parts = f.formatToParts(sample);
    if (parts.count === 0) throw new Error("parts count");
    let joined = ""; for (const part of parts) joined += part.value;
    expectText(joined, text, "parts match");
    checkRoundTrip(r);
}

function checkDurationFields(): void {
    let empty = new Duration();
    if (empty.years !== null || empty.months !== null || empty.weeks !== null || empty.days !== null || empty.hours !== null
        || empty.minutes !== null || empty.seconds !== null || empty.milliseconds !== null || empty.microseconds !== null || empty.nanoseconds !== null) throw new Error("Duration defaults");
    let d = new Duration();
    d.years = 1; d.months = 2; d.weeks = 3; d.days = 4; d.hours = 5;
    d.minutes = 6; d.seconds = 7; d.milliseconds = 8; d.microseconds = 9; d.nanoseconds = 10;
    expectInt(d.years, 1, "duration years"); expectInt(d.months, 2, "duration months"); expectInt(d.weeks, 3, "duration weeks"); expectInt(d.days, 4, "duration days");
    expectInt(d.hours, 5, "duration hours"); expectInt(d.minutes, 6, "duration minutes"); expectInt(d.seconds, 7, "duration seconds");
    expectInt(d.milliseconds, 8, "duration milliseconds"); expectInt(d.microseconds, 9, "duration microseconds"); expectInt(d.nanoseconds, 10, "duration nanoseconds");
    let longOptions = new DurationFormatOptions(); longOptions.style = "long";
    const full = new DurationFormat("en-US", longOptions);
    let units = "";
    for (const part of full.formatToParts(d)) {
        if (part.type === "unit") units += (part.unit ?? "") + " ";
    }
    if (units !== "year month week day hour minute second millisecond microsecond nanosecond ") {
        throw new Error("duration field formatting");
    }
}

function checkNegative(): void {
    let d = new Duration(); d.hours = 1; d.minutes = -2;
    let o = new DurationFormatOptions(); o.style = "digital";
    const f = new DurationFormat("en-US", o);
    try {
        f.format(d);
        throw new Error("accepted mixed signs");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
}

export function main(): void {
    checkOptionDefaults();
    checkDefaultConstructors();
    checkSupplied();
    checkFractional();
    checkDurationFields();
    checkNegative();
    console.log("intl duration-options ok");
}
