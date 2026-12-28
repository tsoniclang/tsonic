// Owns the JavaScript natives for RelativeTimeFormat over the platform Intl.RelativeTimeFormat.
import {
    checkedLocaleTags,
    invalidValueFailure,
    partsToRecords,
    platformOptions
} from "./options.mjs";

export function nativeCreateRelativeTimeFormat(locales, options) {
    const tags = checkedLocaleTags(locales);
    return new Intl.RelativeTimeFormat(tags, platformOptions(options));
}

export function nativeRelativeTimeFormatFormat(formatter, value, unit) {
    try {
        return formatter.format(value, unit);
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeRelativeTimeFormatFormatToParts(formatter, value, unit) {
    try {
        return partsToRecords(formatter.formatToParts(value, unit));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeRelativeTimeFormatResolvedOptions(formatter) {
    const resolved = formatter.resolvedOptions();
    return {
        locale: resolved.locale,
        numeric: resolved.numeric,
        style: resolved.style
    };
}
