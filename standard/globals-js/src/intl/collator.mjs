// Owns the JavaScript natives for Collator over the platform Intl.Collator.
import { checkedLocaleTags, invalidValueFailure, platformOptions } from "./options.mjs";

export function nativeCreateCollator(locales, options) {
    const tags = checkedLocaleTags(locales);
    try {
        return new Intl.Collator(tags, platformOptions(options));
    } catch (error) {
        throw invalidValueFailure(error);
    }
}

export function nativeCollatorCompare(collator, a, b) {
    const result = collator.compare(a, b);
    return result < 0 ? -1 : result > 0 ? 1 : 0;
}

export function nativeCollatorResolvedOptions(collator) {
    const resolved = collator.resolvedOptions();
    return {
        locale: resolved.locale,
        usage: resolved.usage,
        sensitivity: resolved.sensitivity,
        ignorePunctuation: resolved.ignorePunctuation,
        collation: resolved.collation,
        numeric: resolved.numeric,
        caseFirst: resolved.caseFirst
    };
}
