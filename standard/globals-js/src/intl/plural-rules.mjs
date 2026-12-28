// Owns the JavaScript natives for PluralRules over the platform Intl.PluralRules.
import {
    checkedLocaleTags,
    invalidValueFailure,
    platformOptions
} from "./options.mjs";

export function nativeCreatePluralRules(locales, options) {
    const tags = checkedLocaleTags(locales);
    try {
        return new Intl.PluralRules(tags, platformOptions(options));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativePluralRulesSelect(plural, value) {
    return plural.select(value);
}

export function nativePluralRulesSelectRange(plural, start, end) {
    try {
        return plural.selectRange(start, end);
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativePluralRulesResolvedOptions(plural) {
    const resolved = plural.resolvedOptions();
    return {
        locale: resolved.locale,
        type: resolved.type,
        minimumIntegerDigits: resolved.minimumIntegerDigits,
        minimumFractionDigits: resolved.minimumFractionDigits ?? null,
        maximumFractionDigits: resolved.maximumFractionDigits ?? null,
        minimumSignificantDigits: resolved.minimumSignificantDigits ?? null,
        maximumSignificantDigits: resolved.maximumSignificantDigits ?? null
    };
}
