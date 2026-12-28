// Owns the JavaScript natives for Segmenter over the platform Intl.Segmenter.
import {
    checkedLocaleTags,
    platformOptions
} from "./options.mjs";

export function nativeCreateSegmenter(locales, options) {
    const tags = checkedLocaleTags(locales);
    return new Intl.Segmenter(tags, platformOptions(options));
}

export function nativeSegmenterSegment(segmenter, text) {
    const result = [];
    for (const part of segmenter.segment(text)) {
        result.push({
            segment: part.segment,
            index: part.index,
            isWordLike: typeof part.isWordLike === "boolean" ? part.isWordLike : null
        });
    }
    return result;
}

export function nativeSegmenterResolvedOptions(segmenter) {
    const resolved = segmenter.resolvedOptions();
    return {
        locale: resolved.locale,
        granularity: resolved.granularity
    };
}
