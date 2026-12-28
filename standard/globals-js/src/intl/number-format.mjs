// Owns the JavaScript natives for NumberFormat over the platform Intl.NumberFormat.
import {
    checkedLocaleTags,
    invalidValueFailure,
    partsToRecords,
    platformOptions
} from "./options.mjs";

export function nativeCreateNumberFormat(locales, options) {
    const tags = checkedLocaleTags(locales);
    try {
        return new Intl.NumberFormat(tags, platformOptions(options));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeNumberFormatFormat(formatter, value) {
    return formatter.format(value);
}

export function nativeNumberFormatFormatToParts(formatter, value) {
    return partsToRecords(formatter.formatToParts(value));
}

export function nativeNumberFormatFormatRange(formatter, start, end) {
    try {
        return formatter.formatRange(start, end);
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeNumberFormatFormatRangeToParts(formatter, start, end) {
    try {
        return partsToRecords(formatter.formatRangeToParts(start, end));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeNumberFormatResolvedOptions(formatter) {
    const resolved = formatter.resolvedOptions();
    return {
        locale: resolved.locale,
        numberingSystem: resolved.numberingSystem,
        style: resolved.style,
        currency: resolved.currency ?? null,
        unit: resolved.unit ?? null,
        notation: resolved.notation,
        minimumIntegerDigits: resolved.minimumIntegerDigits,
        minimumFractionDigits: resolved.minimumFractionDigits ?? null,
        maximumFractionDigits: resolved.maximumFractionDigits ?? null,
        minimumSignificantDigits: resolved.minimumSignificantDigits ?? null,
        maximumSignificantDigits: resolved.maximumSignificantDigits ?? null
    };
}
