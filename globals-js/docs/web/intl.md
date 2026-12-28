## js:intl

### Internationalization

```ts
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
    constructor(
        locale: string,
        usage: string,
        sensitivity: string,
        ignorePunctuation: boolean,
        collation: string,
        numeric: boolean,
        caseFirst: string
    );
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
    constructor(
        locale: string,
        calendar: string,
        numberingSystem: string,
        timeZone: string,
        hour12: boolean | null,
        hourCycle: string | null,
        dateStyle: string | null,
        timeStyle: string | null
    );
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
    constructor(
        locale: string,
        numberingSystem: string,
        style: string,
        currency: string | null,
        unit: string | null,
        notation: string,
        minimumIntegerDigits: int32,
        minimumFractionDigits: int32 | null,
        maximumFractionDigits: int32 | null,
        minimumSignificantDigits: int32 | null,
        maximumSignificantDigits: int32 | null
    );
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
    constructor(
        locale: string,
        type: string,
        minimumIntegerDigits: int32,
        minimumFractionDigits: int32 | null,
        maximumFractionDigits: int32 | null,
        minimumSignificantDigits: int32 | null,
        maximumSignificantDigits: int32 | null
    );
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
```

The resolved digit fields are nullable. Significant-digit rounding can omit both fraction fields and fraction rounding can omit both significant fields. Date-only output can omit hourCycle and hour12. Preserve these absences as null.

**Behavior.** The module `js:intl` exports the standard named formatter and
locale classes and the top-level functions `supportedValuesOf` and
`getCanonicalLocales`. `import * as Intl from "js:intl"` gives the standard
constructors, so `new Intl.NumberFormat("de", options)` constructs a platform
`NumberFormat`. Each formatter constructor has a no-options form, a locales
form and a locales plus options form. `DisplayNames` always requires its real
options argument because the platform has no default type. The options form
takes a non-null option object, and a null option field means the platform
default. A locale argument is one BCP 47 tag or a read slice of tags copied
during the call. `getCanonicalLocales` canonicalizes one tag or a read slice of
tags and returns an owned list. `supportedValuesOf` returns a new owned sorted
list for `calendar`,
`collation`, `currency`, `numberingSystem`, `timeZone` or `unit`. Any other key
fails with `ERR_INVALID_ARG_VALUE`. `format` returns text. `formatToParts` and
`formatRangeToParts` return ordered owned parts. `DateTimeFormat` takes
milliseconds since the epoch to match `Date.getTime`. `formatRange` fails with
`ERR_INVALID_ARG_VALUE` for an invalid range. `PluralRules.select` and
`selectRange` return the platform category. `RelativeTimeFormat` accepts units
`year`, `quarter`, `month`, `week`, `day`, `hour`, `minute` and `second`. An
unknown unit fails with `ERR_INVALID_ARG_VALUE`. `ListFormat.format` joins a
read slice of texts. `Segmenter.segment` returns an owned `Segments` snapshot
built from its owned entries. `containing` finds the segment at a UTF-16 index
or null. `DisplayNames` requires type `language`, `region`, `script`,
`currency`, `calendar` or `dateTimeField`. `of` returns the localized name or
null. `Locale` parses and canonicalizes a tag. `maximize` and `minimize` return
new `Locale` handles built through a private handle constructor inside
`Locale`. Formatter handles are not closeable. They own platform state and
release with their owner. `IntlPart`, resolved option classes, `SegmentData`
and `Segments` are owned plain-data snapshots. Formatter and `Locale` instances
keep typed internal handles in their private modules as private
implementation details. Public constructors take only locale data and options.

**Ownership and errors.** Options classes and locale slices are copied
synchronously when passed to a constructor or top-level function. No option
object, slice or text is retained after the call.
Result handles own platform state. Returned arrays and part or segment values
are owned. No formatter calls program code. Invalid locale tags fail with
`Error` carrying the platform `RangeError` message. Invalid option values and
unknown keys or units fail with `ERR_INVALID_ARG_VALUE`. `ListFormat.format`
takes `Slice<string>` synchronously and never stores it. `Segments.toArray`
returns a new owned array, and `containing` returns a copied snapshot or null.

**JavaScript implementation.** The private modules in `src/intl/` own typed scalar option records, the corresponding native handle, its operations and synchronous rules. The public entry `src/intl.ts` exports only the named classes and functions. Use the common option conversion in `src/intl/options.mjs` to omit null fields from each record. No class of the program is inspected in JavaScript. Date methods use the same date and time options as the formatter and the platform's own defaults for date, time or both. Invalid locale tags and option values remain distinct failures.
The platform receives typed records and strings without getters or
callbacks. Locale syntax errors propagate with the original platform
message. Option failures add the promised code to that message once.

`Locale` takes a single tag and ignores `localeMatcher`, just as Node
does. `DisplayNames` validates `languageDisplay` for every type. A valid
value has an effect only on language names. In Node 26.13.1
`new Intl.DisplayNames("en-US", { type: "region", languageDisplay: "dialect" }).of("US")`
gives `United States` and a single locale accepts an unused matcher.
`Locale.numeric` gives a boolean, false when absent. For list format,
segmenter, relative time and display names the platform receives checked
locale tags and fully validated scalar options. Their constructors need
no second handler for option failure. `NumberFormat.formatToParts`
accepts all floating-point values, including infinities and NaN, just
as `format` does. Both calls always have a result.

`DurationFormat` uses the platform locale and unit display options. Omitted
parts are absent. At least one part must be present, all nonzero parts have
the same sign. On JavaScript the host limits individual fields and the
combined duration. Test those limits and the unsigned NaN returned by
JavaScript in `test/platform/javascript/intl.ts`. Mojo passes native numbers to ICU
and formats every signed 64-bit duration component exactly.
Reject invalid parts and fractional digit counts outside 0 to 9 before
formatting. The resolved options snapshot requires every resolved string.
Constructing `DurationFormatResolvedOptions` with a null required option field
fails with `ERR_INVALID_ARG_VALUE`.

**Differences.** The sum of duration parts below one second is exact on Mojo and has the precision of the JavaScript engine (about 16 digits) on JavaScript.

**Omissions.** No invented `Intl` class or factory methods are exposed. The
host exposes no `Intl.MessageFormat`. The full CLDR option matrix beyond the
declared fields is not offered. Unsupported option fields are absent rather
than dynamically ignored. No locale database enumeration beyond
`supportedValuesOf`. `Locale` extension fields beyond `LocaleOptions` are not
exposed. Subclasses and `Symbol.toStringTag` are omitted. `formatMatcher` and
`roundingMode` fields go directly to the supported Node runtime.

**Installed clients.** `contract/cases/intl` contains `calendar.ts`, `bad-dates.ts`, `number-errors.ts`, `language-errors.ts`, `limits.ts`, `collate.ts`, `date-options.ts`, `duration.ts`, `duration-options.ts`, `locale-options.ts`, `locales.ts`, `number-options.ts`, `numbers.ts`, `parts.ts`, `resolved.ts`, `rounding.ts`, `segment.ts`.

**Required checks.** collator compare, date format parts, date format range,
number format currency, number format notation, plural select, relative time,
duration format, duration mixed signs, list format, segmenter words, display
names, locale maximize, supported values, canonical locales, constructor no
options, invalid locale, invalid individual option names, omitted duration
parts, range errors and limits, absent display names and the distinction
between validation and an option the platform ignores.

### Files of intl

- `contract/cases/intl/bad-dates.out`, `contract/cases/intl/bad-dates.ts`
- `contract/cases/intl/language-errors.out`, `contract/cases/intl/language-errors.ts`
- `contract/cases/intl/limits.out`, `contract/cases/intl/limits.ts`
- `contract/cases/intl/number-errors.out`, `contract/cases/intl/number-errors.ts`
- `contract/cases/intl/calendar.out`, `contract/cases/intl/calendar.ts`
- `contract/cases/intl/collate.out`, `contract/cases/intl/collate.ts`
- `contract/cases/intl/date-options.out`, `contract/cases/intl/date-options.ts`
- `contract/cases/intl/duration-options.out`, `contract/cases/intl/duration-options.ts`
- `contract/cases/intl/duration.out`, `contract/cases/intl/duration.ts`
- `contract/cases/intl/locale-options.out`, `contract/cases/intl/locale-options.ts`
- `contract/cases/intl/locales.out`, `contract/cases/intl/locales.ts`
- `contract/cases/intl/number-options.out`, `contract/cases/intl/number-options.ts`
- `contract/cases/intl/numbers.out`, `contract/cases/intl/numbers.ts`
- `contract/cases/intl/parts.out`, `contract/cases/intl/parts.ts`
- `contract/cases/intl/resolved.out`, `contract/cases/intl/resolved.ts`
- `contract/cases/intl/rounding.out`, `contract/cases/intl/rounding.ts`
- `contract/cases/intl/segment.out`, `contract/cases/intl/segment.ts`
- `src/intl.ts`
- `src/intl/collator.mjs`, `src/intl/collator.rules.json`, `src/intl/collator.ts`
- `src/intl/date-time-format.mjs`, `src/intl/date-time-format.rules.json`, `src/intl/date-time-format.ts`
- `src/intl/display-names.mjs`, `src/intl/display-names.rules.json`, `src/intl/display-names.ts`
- `src/intl/duration-format.mjs`, `src/intl/duration-format.rules.json`, `src/intl/duration-format.ts`
- `src/intl/list-format.mjs`, `src/intl/list-format.rules.json`, `src/intl/list-format.ts`
- `src/intl/locale.mjs`, `src/intl/locale.rules.json`, `src/intl/locale.ts`
- `src/intl/number-format.mjs`, `src/intl/number-format.rules.json`, `src/intl/number-format.ts`
- `src/intl/options.mjs`, `src/intl/options.ts`
- `src/intl/parts.mjs`, `src/intl/parts.rules.json`, `src/intl/parts.ts`
- `src/intl/plural-rules.mjs`, `src/intl/plural-rules.rules.json`, `src/intl/plural-rules.ts`
- `src/intl/relative-time-format.mjs`, `src/intl/relative-time-format.rules.json`, `src/intl/relative-time-format.ts`
- `src/intl/segmenter.mjs`, `src/intl/segmenter.rules.json`, `src/intl/segmenter.ts`
