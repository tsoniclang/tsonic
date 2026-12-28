import { console } from "js:globals";
import {
    Collator,
    CollatorOptions,
    ListFormat,
    ListFormatOptions,
    DisplayNames,
    DisplayNamesOptions,
    Locale,
    LocaleOptions,
    Segmenter,
    SegmenterOptions
} from "js:intl";

function rejectCollator(options: CollatorOptions, message: string): void {
    try { new Collator("en-US", options); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

function rejectListFormat(options: ListFormatOptions, message: string): void {
    try { new ListFormat("en-US", options); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

function rejectDisplayNames(options: DisplayNamesOptions, message: string): void {
    try { new DisplayNames("en-US", options); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

function rejectLocale(options: LocaleOptions, message: string): void {
    try { new Locale("en-US", options); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

function rejectSegmenter(options: SegmenterOptions, message: string): void {
    try { new Segmenter("en-US", options); }
    catch (error) {
        if (error.message !== "ERR_INVALID_ARG_VALUE: " + message) throw move(error);
        return;
    }
    throw new Error("accepted " + message);
}

function checkCollatorErrors(): void {
    let collatorLocaleMatcher = new CollatorOptions();
    collatorLocaleMatcher.localeMatcher = "invalid";
    rejectCollator(collatorLocaleMatcher, "Invalid collator localeMatcher");

    let collatorUsage = new CollatorOptions();
    collatorUsage.usage = "invalid";
    rejectCollator(collatorUsage, "Invalid collator usage");

    let collatorSensitivity = new CollatorOptions();
    collatorSensitivity.sensitivity = "invalid";
    rejectCollator(collatorSensitivity, "Invalid collator sensitivity");

    let collatorCaseFirst = new CollatorOptions();
    collatorCaseFirst.caseFirst = "invalid";
    rejectCollator(collatorCaseFirst, "Invalid collator caseFirst");
}

function checkListFormatErrors(): void {
    let listLocaleMatcher = new ListFormatOptions();
    listLocaleMatcher.localeMatcher = "invalid";
    rejectListFormat(listLocaleMatcher, "Invalid list format localeMatcher");

    let listType = new ListFormatOptions();
    listType.type = "invalid";
    rejectListFormat(listType, "Invalid list format type");

    let listStyle = new ListFormatOptions();
    listStyle.style = "invalid";
    rejectListFormat(listStyle, "Invalid list format style");
}

function checkDisplayNamesErrors(): void {
    let displayType = new DisplayNamesOptions("invalid");
    rejectDisplayNames(displayType, "Invalid display names type");

    let displayLocaleMatcher = new DisplayNamesOptions("language");
    displayLocaleMatcher.localeMatcher = "invalid";
    rejectDisplayNames(displayLocaleMatcher, "Invalid display names localeMatcher");

    let displayStyle = new DisplayNamesOptions("language");
    displayStyle.style = "invalid";
    rejectDisplayNames(displayStyle, "Invalid display names style");

    let displayFallback = new DisplayNamesOptions("language");
    displayFallback.fallback = "invalid";
    rejectDisplayNames(displayFallback, "Invalid display names fallback");

    let displayLanguageDisplay = new DisplayNamesOptions("language");
    displayLanguageDisplay.languageDisplay = "invalid";
    rejectDisplayNames(displayLanguageDisplay, "Invalid display names languageDisplay");

    let displayRegionDialect = new DisplayNamesOptions("region");
    displayRegionDialect.languageDisplay = "dialect";
    const display = new DisplayNames("en-US", displayRegionDialect);
    if ((display.of("US") ?? "") !== "United States") throw new Error("region with dialect");
}

function checkLocaleErrors(): void {
    let unusedMatcher = new LocaleOptions();
    unusedMatcher.localeMatcher = "invalid";
    const locale = new Locale("en-US", unusedMatcher);
    if (locale.baseName() !== "en-US" || (locale.numeric() ?? true)) throw new Error("single locale");

    let localeHourCycle = new LocaleOptions();
    localeHourCycle.hourCycle = "invalid";
    rejectLocale(localeHourCycle, "Invalid locale hourCycle");

    let localeCaseFirst = new LocaleOptions();
    localeCaseFirst.caseFirst = "invalid";
    rejectLocale(localeCaseFirst, "Invalid locale caseFirst");
}

function checkSegmenterErrors(): void {
    let segmenterLocaleMatcher = new SegmenterOptions();
    segmenterLocaleMatcher.localeMatcher = "invalid";
    rejectSegmenter(segmenterLocaleMatcher, "Invalid segmenter localeMatcher");

    let segmenterGranularity = new SegmenterOptions();
    segmenterGranularity.granularity = "invalid";
    rejectSegmenter(segmenterGranularity, "Invalid segmenter granularity");
}

export function main(): void {
    checkCollatorErrors();
    checkListFormatErrors();
    checkDisplayNamesErrors();
    checkLocaleErrors();
    checkSegmenterErrors();

    console.log("language-errors ok");
}
