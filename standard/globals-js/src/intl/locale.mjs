// Owns the JavaScript natives for Locale over the platform Intl.Locale.
import {
    invalidValueFailure,
    platformOptions
} from "./options.mjs";

function optionalString(value) {
    return value === undefined ? null : value;
}

export function nativeCreateLocale(tag, options) {
    Intl.getCanonicalLocales(tag);
    try {
        return new Intl.Locale(tag, platformOptions(options));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeLocaleBaseName(locale) {
    return locale.baseName;
}

export function nativeLocaleLanguage(locale) {
    return locale.language;
}

export function nativeLocaleScript(locale) {
    return optionalString(locale.script);
}

export function nativeLocaleRegion(locale) {
    return optionalString(locale.region);
}

export function nativeLocaleCalendar(locale) {
    return optionalString(locale.calendar);
}

export function nativeLocaleCollation(locale) {
    return optionalString(locale.collation);
}

export function nativeLocaleHourCycle(locale) {
    return optionalString(locale.hourCycle);
}

export function nativeLocaleCaseFirst(locale) {
    return optionalString(locale.caseFirst);
}

export function nativeLocaleNumeric(locale) {
    return locale.numeric;
}

export function nativeLocaleNumberingSystem(locale) {
    return optionalString(locale.numberingSystem);
}

export function nativeLocaleToString(locale) {
    return locale.toString();
}

export function nativeLocaleMaximize(locale) {
    return locale.maximize();
}

export function nativeLocaleMinimize(locale) {
    return locale.minimize();
}
