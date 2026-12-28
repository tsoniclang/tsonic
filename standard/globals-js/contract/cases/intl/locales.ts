// Checks locale canonicalization, malformed tags, Locale, supported values, display names and lists.
import { console } from "js:globals";
import {
    getCanonicalLocales, supportedValuesOf, Locale, LocaleOptions,
    DisplayNames, DisplayNamesOptions, ListFormat, ListFormatOptions
} from "js:intl";
function text(value: string | null): string {
    if (value === null) return "none";
    return value;
}
function contains(items: Slice<string>, target: string): boolean {
    for (const item of items) { if (item === target) return true; }
    return false;
}
function rejected(tag: string): string {
    try { getCanonicalLocales(tag); }
    catch (error) {
        if (error.message === "") throw new Error("empty locale message");
        try { new Locale(tag); }
        catch (localeError) {
            if (localeError.message === "") throw new Error("empty locale message");
            return `locale rejected ${tag}`;
        }
        throw new Error(`Locale accepted ${tag}`);
    }
    throw new Error(`accepted bad locale ${tag}`);
}
function checkCanonicalLocales(): void {
    const one = getCanonicalLocales("EN-us");
    if (one.count !== 1 || one[0] !== "en-US") throw new Error("canonical one");
    console.log(`one: ${one[0]}`);
    let tags: string[] = [];
    tags.add("fr-fr"); tags.add("DE-de");
    const many = getCanonicalLocales(tags);
    if (many.count !== 2 || many[0] !== "fr-FR" || many[1] !== "de-DE") throw new Error("canonical many");
    console.log(`many: ${many[0]}, ${many[1]}`);
    console.log(rejected("en_US"));
    console.log(rejected("en--US"));
    console.log(rejected("123"));
}
function checkLocaleOptions(): void {
    let badOptions = new LocaleOptions();
    badOptions.hourCycle = "h25";
    try { new Locale("en-US", badOptions); throw new Error("accepted bad locale option"); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw new Error("wrong locale option error");
        console.log("locale option rejected");
    }
    const base = new Locale("EN-us");
    const baseLine = `${base.baseName()} ${base.language()} ${text(base.script())} ${text(base.region())} ${base.toString()}`;
    if (baseLine !== "en-US en none US en-US") throw new Error("locale parse");
    console.log(`locale: ${baseLine}`);
    const zh = new Locale("zh-hans-cn");
    if (zh.baseName() !== "zh-Hans-CN" || zh.language() !== "zh" || (zh.script() ?? "") !== "Hans" || (zh.region() ?? "") !== "CN") throw new Error("zh locale");
    console.log(`zh: ${zh.baseName()} ${zh.language()} ${text(zh.script())} ${text(zh.region())}`);
    const maximized = new Locale("fr").maximize().baseName();
    const minimized = new Locale("fr-Latn-FR").minimize().baseName();
    if (maximized !== "fr-Latn-FR" || minimized !== "fr") throw new Error("locale forms");
    console.log(`forms: ${maximized} ${minimized}`);
    let options = new LocaleOptions();
    options.calendar = "gregory"; options.collation = "phonebk"; options.hourCycle = "h23";
    options.caseFirst = "upper"; options.numeric = true; options.numberingSystem = "latn";
    const configured = new Locale("en-US", options);
    const optionLine = `${text(configured.calendar())} ${text(configured.collation())} ${text(configured.hourCycle())} ${text(configured.caseFirst())} ${text(configured.numberingSystem())}`;
    if (optionLine !== "gregory phonebk h23 upper latn" || (configured.numeric() ?? false) !== true) throw new Error("locale options");
    console.log(`locale options: ${optionLine} true`);
}
function checkSupportedValues(): void {
    const calendars = supportedValuesOf("calendar");
    const currencies = supportedValuesOf("currency");
    const units = supportedValuesOf("unit");
    if (!contains(calendars, "gregory") || !contains(calendars, "iso8601")
        || !contains(currencies, "USD") || !contains(currencies, "EUR")
        || !contains(units, "meter") || !contains(units, "gram")) throw new Error("supported values");
    console.log("supported: calendar currency unit");
}
function checkDisplayNames(): void {
    let regionOptions = new DisplayNamesOptions("region");
    const regions = new DisplayNames("en-US", regionOptions);
    if ((regions.of("US") ?? "") !== "United States") throw new Error("region display");
    let languageOptions = new DisplayNamesOptions("language");
    const languages = new DisplayNames("en-US", languageOptions);
    if ((languages.of("fr") ?? "") !== "French") throw new Error("language display");
    const displayResolved = languages.resolvedOptions();
    if (displayResolved.locale !== "en-US" || displayResolved.type !== "language"
        || displayResolved.style !== "long" || displayResolved.fallback !== "code") throw new Error("display resolved");
    console.log(`display: ${regions.of("US") ?? ""} ${languages.of("fr") ?? ""} ${displayResolved.locale} ${displayResolved.type} ${displayResolved.style} ${displayResolved.fallback}`);
}
function checkListFormat(): void {
    let listOptions = new ListFormatOptions();
    listOptions.type = "conjunction"; listOptions.style = "long";
    const list = new ListFormat("en-US", listOptions);
    let items: string[] = [];
    items.add("red"); items.add("green"); items.add("blue");
    const listText = list.format(items);
    const listResolved = list.resolvedOptions();
    if (listText !== "red, green, and blue" || listResolved.locale !== "en-US"
        || listResolved.type !== "conjunction" || listResolved.style !== "long") throw new Error("list");
    console.log(`list: ${listText} ${listResolved.locale} ${listResolved.type} ${listResolved.style}`);
}
export function main(): void {
    checkCanonicalLocales();
    checkLocaleOptions();
    checkSupportedValues();
    checkDisplayNames();
    checkListFormat();
}
