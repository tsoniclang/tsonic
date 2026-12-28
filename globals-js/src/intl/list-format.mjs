// Owns the JavaScript natives for ListFormat over the platform Intl.ListFormat.
import {
    checkedLocaleTags,
    partsToRecords,
    sliceValues,
    platformOptions
} from "./options.mjs";

export function nativeCreateListFormat(locales, options) {
    const tags = checkedLocaleTags(locales);
    return new Intl.ListFormat(tags, platformOptions(options));
}

export function nativeListFormatFormat(formatter, items) {
    return formatter.format(sliceValues(items));
}

export function nativeListFormatFormatToParts(formatter, items) {
    return partsToRecords(formatter.formatToParts(sliceValues(items)));
}

export function nativeListFormatResolvedOptions(formatter) {
    const resolved = formatter.resolvedOptions();
    return {
        locale: resolved.locale,
        type: resolved.type,
        style: resolved.style
    };
}
