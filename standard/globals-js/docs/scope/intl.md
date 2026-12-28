# Internationalization

## intl.ts

    export function supportedValuesOf(key: string): string[];
    export function getCanonicalLocales(locales: string): string[];
    export function getCanonicalLocales(locales: Slice<string>): string[];

    export class IntlPart {
        constructor(type: string, value: string, unit: string | null, source: string | null);
        readonly type: string;
        readonly value: string;
        readonly unit: string | null;
        readonly source: string | null;
    }

    export class CollatorOptions {
        constructor();
        localeMatcher: string | null;
        usage: string | null;
        sensitivity: string | null;
        ignorePunctuation: boolean | null;
        numeric: boolean | null;
        caseFirst: string | null;
        collation: string | null;
    }

    export class CollatorResolvedOptions {
        constructor(locale: string, usage: string, sensitivity: string, ignorePunctuation: boolean, collation: string, numeric: boolean, caseFirst: string);
        readonly locale: string;
        readonly usage: string;
        readonly sensitivity: string;
        readonly ignorePunctuation: boolean;
        readonly collation: string;
        readonly numeric: boolean;
        readonly caseFirst: string;
    }

    export class Collator {
        constructor();
        constructor(locales: string);
        constructor(locales: Slice<string>);
        constructor(locales: string, options: CollatorOptions);
        constructor(locales: Slice<string>, options: CollatorOptions);
        compare(a: string, b: string): int32;
        resolvedOptions(): CollatorResolvedOptions;
    }

    export class DateTimeFormatOptions {
        constructor();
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
    }

    export class DateTimeResolvedOptions {
        constructor(locale: string, calendar: string, numberingSystem: string, timeZone: string, hour12: boolean | null, hourCycle: string | null, dateStyle: string | null, timeStyle: string | null);
        readonly locale: string;
        readonly calendar: string;
        readonly numberingSystem: string;
        readonly timeZone: string;
        readonly hour12: boolean | null;
        readonly hourCycle: string | null;
        readonly dateStyle: string | null;
        readonly timeStyle: string | null;
    }

    export class DateTimeFormat {
        constructor();
        constructor(locales: string);
        constructor(locales: Slice<string>);
        constructor(locales: string, options: DateTimeFormatOptions);
        constructor(locales: Slice<string>, options: DateTimeFormatOptions);
        format(milliseconds: int64): string;
        formatRange(start: int64, end: int64): string;
        formatRangeToParts(start: int64, end: int64): IntlPart[];
        formatToParts(milliseconds: int64): IntlPart[];
        resolvedOptions(): DateTimeResolvedOptions;
    }

    export class NumberFormatOptions {
        constructor();
        localeMatcher: string | null;
        style: string | null;
        currency: string | null;
        currencyDisplay: string | null;
        currencySign: string | null;
        unit: string | null;
        unitDisplay: string | null;
        notation: string | null;
        compactDisplay: string | null;
        signDisplay: string | null;
        useGrouping: boolean | null;
        minimumIntegerDigits: int32 | null;
        minimumFractionDigits: int32 | null;
        maximumFractionDigits: int32 | null;
        minimumSignificantDigits: int32 | null;
        maximumSignificantDigits: int32 | null;
        roundingMode: string | null;
        roundingIncrement: int32 | null;
    }

    export class NumberResolvedOptions {
        constructor(locale: string, numberingSystem: string, style: string, currency: string | null, unit: string | null, notation: string, minimumIntegerDigits: int32, minimumFractionDigits: int32 | null, maximumFractionDigits: int32 | null, minimumSignificantDigits: int32 | null, maximumSignificantDigits: int32 | null);
        readonly locale: string;
        readonly numberingSystem: string;
        readonly style: string;
        readonly currency: string | null;
        readonly unit: string | null;
        readonly notation: string;
        readonly minimumIntegerDigits: int32;
        readonly minimumFractionDigits: int32 | null;
        readonly maximumFractionDigits: int32 | null;
        readonly minimumSignificantDigits: int32 | null;
        readonly maximumSignificantDigits: int32 | null;
    }

    export class NumberFormat {
        constructor();
        constructor(locales: string);
        constructor(locales: Slice<string>);
        constructor(locales: string, options: NumberFormatOptions);
        constructor(locales: Slice<string>, options: NumberFormatOptions);
        format(value: float64): string;
        formatRange(start: float64, end: float64): string;
        formatRangeToParts(start: float64, end: float64): IntlPart[];
        formatToParts(value: float64): IntlPart[];
        resolvedOptions(): NumberResolvedOptions;
    }

    export class PluralRulesOptions {
        constructor();
        localeMatcher: string | null;
        type: string | null;
        minimumIntegerDigits: int32 | null;
        minimumFractionDigits: int32 | null;
        maximumFractionDigits: int32 | null;
        minimumSignificantDigits: int32 | null;
        maximumSignificantDigits: int32 | null;
    }

    export class PluralRulesResolvedOptions {
        constructor(locale: string, type: string, minimumIntegerDigits: int32, minimumFractionDigits: int32 | null, maximumFractionDigits: int32 | null, minimumSignificantDigits: int32 | null, maximumSignificantDigits: int32 | null);
        readonly locale: string;
        readonly type: string;
        readonly minimumIntegerDigits: int32;
        readonly minimumFractionDigits: int32 | null;
        readonly maximumFractionDigits: int32 | null;
        readonly minimumSignificantDigits: int32 | null;
        readonly maximumSignificantDigits: int32 | null;
    }

    export class PluralRules {
        constructor();
        constructor(locales: string);
        constructor(locales: Slice<string>);
        constructor(locales: string, options: PluralRulesOptions);
        constructor(locales: Slice<string>, options: PluralRulesOptions);
        select(value: float64): string;
        selectRange(start: float64, end: float64): string;
        resolvedOptions(): PluralRulesResolvedOptions;
    }

    export class RelativeTimeFormatOptions {
        constructor();
        localeMatcher: string | null;
        numeric: string | null;
        style: string | null;
    }

    export class RelativeTimeFormatResolvedOptions {
        constructor(locale: string, numeric: string, style: string);
        readonly locale: string;
        readonly numeric: string;
        readonly style: string;
    }

    export class RelativeTimeFormat {
        constructor();
        constructor(locales: string);
        constructor(locales: Slice<string>);
        constructor(locales: string, options: RelativeTimeFormatOptions);
        constructor(locales: Slice<string>, options: RelativeTimeFormatOptions);
        format(value: float64, unit: string): string;
        formatToParts(value: float64, unit: string): IntlPart[];
        resolvedOptions(): RelativeTimeFormatResolvedOptions;
    }

    export class Duration {
        constructor();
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
    }

    export class DurationFormatOptions {
        constructor();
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
    }

    export class DurationFormat {
        constructor();
        constructor(locales: string);
        constructor(locales: Slice<string>);
        constructor(locales: string, options: DurationFormatOptions);
        constructor(locales: Slice<string>, options: DurationFormatOptions);
        format(duration: Duration): string;
        formatToParts(duration: Duration): IntlPart[];
        resolvedOptions(): DurationFormatResolvedOptions;
    }

    export class DurationFormatResolvedOptions {
        constructor(locale: string, options: DurationFormatOptions);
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
    }

    export class ListFormatOptions {
        constructor();
        localeMatcher: string | null;
        type: string | null;
        style: string | null;
    }

    export class ListFormatResolvedOptions {
        constructor(locale: string, type: string, style: string);
        readonly locale: string;
        readonly type: string;
        readonly style: string;
    }

    export class ListFormat {
        constructor();
        constructor(locales: string);
        constructor(locales: Slice<string>);
        constructor(locales: string, options: ListFormatOptions);
        constructor(locales: Slice<string>, options: ListFormatOptions);
        format(items: Slice<string>): string;
        formatToParts(items: Slice<string>): IntlPart[];
        resolvedOptions(): ListFormatResolvedOptions;
    }

    export class SegmenterOptions {
        constructor();
        localeMatcher: string | null;
        granularity: string | null;
    }

    export class SegmentData {
        constructor(segment: string, index: uint32, isWordLike: boolean | null);
        readonly segment: string;
        readonly index: uint32;
        readonly isWordLike: boolean | null;
    }

    export class Segments {
        constructor(entries: owned<SegmentData[]>);
        containing(index: uint32): SegmentData | null;
        toArray(): SegmentData[];
    }

    export class SegmenterResolvedOptions {
        constructor(locale: string, granularity: string);
        readonly locale: string;
        readonly granularity: string;
    }

    export class Segmenter {
        constructor();
        constructor(locales: string);
        constructor(locales: Slice<string>);
        constructor(locales: string, options: SegmenterOptions);
        constructor(locales: Slice<string>, options: SegmenterOptions);
        segment(text: string): Segments;
        resolvedOptions(): SegmenterResolvedOptions;
    }

    export class DisplayNamesOptions {
        constructor(optionsType: string);
        readonly type: string;
        localeMatcher: string | null;
        style: string | null;
        fallback: string | null;
        languageDisplay: string | null;
    }

    export class DisplayNamesResolvedOptions {
        constructor(locale: string, style: string, type: string, fallback: string);
        readonly locale: string;
        readonly style: string;
        readonly type: string;
        readonly fallback: string;
    }

    export class DisplayNames {
        constructor(locales: string, options: DisplayNamesOptions);
        constructor(locales: Slice<string>, options: DisplayNamesOptions);
        of(code: string): string | null;
        resolvedOptions(): DisplayNamesResolvedOptions;
    }

    export class LocaleOptions {
        constructor();
        localeMatcher: string | null;
        calendar: string | null;
        collation: string | null;
        hourCycle: string | null;
        caseFirst: string | null;
        numeric: boolean | null;
        numberingSystem: string | null;
        language: string | null;
        script: string | null;
        region: string | null;
    }

    export class Locale {
        constructor(tag: string);
        constructor(tag: string, options: LocaleOptions);
        baseName(): string;
        language(): string;
        script(): string | null;
        region(): string | null;
        calendar(): string | null;
        collation(): string | null;
        hourCycle(): string | null;
        caseFirst(): string | null;
        numeric(): boolean | null;
        numberingSystem(): string | null;
        toString(): string;
        maximize(): Locale;
        minimize(): Locale;
    }
