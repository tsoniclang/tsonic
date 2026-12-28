import { console } from "js:globals";
import { DateTimeFormat, DateTimeFormatOptions, DateTimeResolvedOptions, IntlPart } from "js:intl";

function findPartValue(parts: Slice<IntlPart>, wanted: string): string {
    for (const part of parts) {
        if (part.type === wanted) return part.value;
    }
    return "";
}

function findRangePartValue(
    parts: Slice<IntlPart>,
    wantedType: string,
    wantedSource: string
): string {
    for (const part of parts) {
        if (part.type === wantedType && (part.source ?? "") === wantedSource) {
            return part.value;
        }
    }
    return "";
}

function checkOptionDefaults(): void {
    const options = new DateTimeFormatOptions();
    if (options.localeMatcher !== null || options.timeZone !== null
        || options.hour12 !== null || options.hourCycle !== null
        || options.calendar !== null || options.numberingSystem !== null
        || options.dateStyle !== null || options.timeStyle !== null
        || options.weekday !== null || options.era !== null
        || options.year !== null || options.month !== null
        || options.day !== null || options.hour !== null
        || options.minute !== null || options.second !== null
        || options.fractionalSecondDigits !== null
        || options.dayPeriod !== null || options.timeZoneName !== null
        || options.formatMatcher !== null) {
        throw new Error("option defaults");
    }
}

function checkConstructors(when: int64): void {
    const plain = new DateTimeFormat();
    if (plain.format(when) === "") throw new Error("default constructor");
    const plainResolved = plain.resolvedOptions();
    if (plainResolved.locale === "" || plainResolved.timeZone === "") {
        throw new Error("default resolved");
    }

    const named = new DateTimeFormat("en-US");
    if (named.format(when) === "") throw new Error("string locale format");
    const namedResolved = named.resolvedOptions();
    if (namedResolved.locale !== "en-US") throw new Error("string locale");

    const tags: string[] = ["en-US"];
    const sliced = new DateTimeFormat(tags);
    if (sliced.format(when) === "") throw new Error("slice locale format");
    const slicedResolved = sliced.resolvedOptions();
    if (slicedResolved.locale !== "en-US") throw new Error("slice locale");

    const tagsWithOptions: string[] = ["en-US"];
    let options = new DateTimeFormatOptions();
    options.timeZone = "UTC";
    options.year = "numeric";
    options.month = "2-digit";
    options.day = "2-digit";
    const withOptions = new DateTimeFormat(tagsWithOptions, options);
    if (withOptions.format(when) !== "03/05/2024") {
        throw new Error("slice plus options constructor");
    }
    const withResolved = withOptions.resolvedOptions();
    if (withResolved.timeZone !== "UTC") throw new Error("slice plus options resolved");
}

function checkBasicOptions(when: int64): void {
    let options = new DateTimeFormatOptions();
    options.localeMatcher = "lookup";
    options.calendar = "gregory";
    options.numberingSystem = "latn";
    options.formatMatcher = "basic";
    options.timeZone = "UTC";
    options.year = "numeric";
    options.month = "2-digit";
    options.day = "2-digit";
    const formatter = new DateTimeFormat("en-US", options);
    if (formatter.format(when) !== "03/05/2024") {
        throw new Error("basic option format");
    }
    const resolved = formatter.resolvedOptions();
    if (resolved.locale !== "en-US" || resolved.calendar !== "gregory"
        || resolved.numberingSystem !== "latn" || resolved.timeZone !== "UTC"
        || resolved.dateStyle !== null || resolved.timeStyle !== null) {
        throw new Error("basic option resolved");
    }

    let digits = new DateTimeFormatOptions();
    digits.timeZone = "UTC";
    digits.numberingSystem = "arab";
    digits.year = "numeric";
    const arabic = new DateTimeFormat("en-US", digits);
    const arabicResolved = arabic.resolvedOptions();
    if (arabicResolved.numberingSystem !== "arab") {
        throw new Error("numbering system option");
    }
    if (arabic.format(when) === "2024") {
        throw new Error("numbering system format");
    }
}

function checkDateOptions(when: int64): void {
    let week = new DateTimeFormatOptions();
    week.timeZone = "UTC";
    week.weekday = "short";
    week.year = "numeric";
    week.month = "short";
    week.day = "numeric";
    const weekFmt = new DateTimeFormat("en-US", week);
    if (weekFmt.format(when) !== "Tue, Mar 5, 2024") {
        throw new Error("weekday option");
    }

    let eraOptions = new DateTimeFormatOptions();
    eraOptions.timeZone = "UTC";
    eraOptions.era = "short";
    eraOptions.year = "numeric";
    const eraFmt = new DateTimeFormat("en-US", eraOptions);
    if (eraFmt.format(when) !== "2024 AD") {
        throw new Error("era option");
    }
}

function checkClockOptions(when: int64): void {
    let zone = new DateTimeFormatOptions();
    zone.timeZone = "UTC";
    zone.hour = "numeric";
    zone.minute = "2-digit";
    zone.hour12 = true;
    zone.timeZoneName = "short";
    const zoneFmt = new DateTimeFormat("en-US", zone);
    const zoneParts = zoneFmt.formatToParts(when);
    if (findPartValue(zoneParts, "hour") !== "6"
        || findPartValue(zoneParts, "minute") !== "07"
        || findPartValue(zoneParts, "dayPeriod") !== "AM"
        || findPartValue(zoneParts, "timeZoneName") !== "UTC") {
        throw new Error("hour12 timeZoneName options");
    }
    const zoneResolved = zoneFmt.resolvedOptions();
    if ((zoneResolved.hour12 ?? false) !== true || zoneResolved.timeZone !== "UTC") throw new Error("hour12 resolved");

    let base = new DateTimeFormatOptions();
    base.timeZone = "UTC";
    base.hour = "numeric";
    const baseFmt = new DateTimeFormat("en-US", base);
    const baseParts = baseFmt.formatToParts(when);
    if (findPartValue(baseParts, "dayPeriod") !== "AM") throw new Error("en-US AM baseline");

    let flexible = new DateTimeFormatOptions();
    flexible.timeZone = "UTC";
    flexible.hour = "numeric";
    flexible.dayPeriod = "short";
    const flexibleFmt = new DateTimeFormat("en-US", flexible);
    const flexibleParts = flexibleFmt.formatToParts(when);
    const flexiblePeriod = findPartValue(flexibleParts, "dayPeriod");
    if (flexiblePeriod === "" || flexiblePeriod === "AM") throw new Error("dayPeriod option");

    let frac = new DateTimeFormatOptions();
    frac.timeZone = "UTC";
    frac.hour = "2-digit";
    frac.minute = "2-digit";
    frac.second = "2-digit";
    frac.hourCycle = "h23";
    frac.fractionalSecondDigits = 3;
    const fracFmt = new DateTimeFormat("en-US", frac);
    if (fracFmt.format(when) !== "06:07:08.000") throw new Error("fractionalSecondDigits option");
}

function checkTimeStyle(when: int64): void {
    let options = new DateTimeFormatOptions();
    options.timeZone = "UTC";
    options.timeStyle = "short";
    const formatter = new DateTimeFormat("en-US", options);
    if (formatter.format(when) !== "6:07 AM") throw new Error("timeStyle format");
    const resolved = formatter.resolvedOptions();
    if ((resolved.timeStyle ?? "") !== "short" || resolved.dateStyle !== null) throw new Error("timeStyle resolved");
}

function checkIntlPart(): void {
    const part = new IntlPart("literal", "x", "unit-x", "source-y");
    if (part.type !== "literal" || part.value !== "x"
        || (part.unit ?? "") !== "unit-x"
        || (part.source ?? "") !== "source-y") {
        throw new Error("IntlPart constructor");
    }
    const bare = new IntlPart("literal", "y", null, null);
    if (bare.unit !== null || bare.source !== null) {
        throw new Error("IntlPart nullable fields");
    }
}

function checkResolvedRecord(): void {
    const direct = new DateTimeResolvedOptions(
        "en-US", "gregory", "latn", "UTC", true, "h12", "short", "medium"
    );
    if (direct.locale !== "en-US" || direct.calendar !== "gregory"
        || direct.numberingSystem !== "latn" || direct.timeZone !== "UTC"
        || (direct.hour12 ?? false) !== true
        || (direct.hourCycle ?? "") !== "h12"
        || (direct.dateStyle ?? "") !== "short"
        || (direct.timeStyle ?? "") !== "medium") {
        throw new Error("resolved record");
    }
}

function checkRangeMethods(when: int64): void {
    let options = new DateTimeFormatOptions();
    options.timeZone = "UTC";
    options.year = "numeric";
    options.month = "2-digit";
    options.day = "2-digit";
    const formatter = new DateTimeFormat("en-US", options);
    const end: int64 = 1709791628000;
    const range = formatter.formatRange(when, end);
    if (range === "" || range !== "3/5/2024 – 3/7/2024") throw new Error("formatRange");
    const parts = formatter.formatRangeToParts(when, end);
    if (findPartValue(parts, "year") !== "2024"
        || findRangePartValue(parts, "day", "startRange") !== "5"
        || findRangePartValue(parts, "day", "endRange") !== "7") {
        throw new Error("formatRangeToParts");
    }
}

export function main(): void {
    const when: int64 = 1709618828000;
    checkOptionDefaults();
    checkConstructors(when);
    checkBasicOptions(when);
    checkDateOptions(when);
    checkClockOptions(when);
    checkTimeStyle(when);
    checkIntlPart();
    checkResolvedRecord();
    checkRangeMethods(when);
    console.log("records-l2-datetime ok");
}
