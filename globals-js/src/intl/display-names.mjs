// Owns the JavaScript natives for DisplayNames over the platform Intl.DisplayNames.
import {
    checkedLocaleTags,
    invalidValueFailure,
    platformOptions
} from "./options.mjs";

export function nativeCreateDisplayNames(locales, options) {
    const tags = checkedLocaleTags(locales);
    return new Intl.DisplayNames(tags, platformOptions(options));
}

export function nativeDisplayNamesOf(display, code) {
    try {
        const result = display.of(code);
        return result === undefined ? null : result;
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeDisplayNamesResolvedOptions(display) {
    const resolved = display.resolvedOptions();
    return {
        locale: resolved.locale,
        style: resolved.style,
        type: resolved.type,
        fallback: resolved.fallback
    };
}
