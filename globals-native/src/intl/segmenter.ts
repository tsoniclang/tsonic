// Segment indices are UTF-16 offsets.
import { NativeIntl, intl } from "./icu";
import { emptyLocales, oneLocale } from "./options";
import { selected } from "./values";

declare class NativeSegments implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeSegments(service: NativeIntl, locale: string, granularity: string, text: string): NativeSegments;
declare function nativeSegmentCount(values: NativeSegments): uint32;
declare function nativeSegmentText(values: NativeSegments, index: uint32): string;
declare function nativeSegmentStart(values: NativeSegments, index: uint32): uint32;
declare function nativeSegmentWord(values: NativeSegments, index: uint32): boolean | null;

export class SegmenterOptions {
    localeMatcher: string | null;
    granularity: string | null;

    constructor() {
        this.localeMatcher = null;
        this.granularity = null;
    }
}

export class SegmentData {
    readonly segment: string;
    readonly index: uint32;
    readonly isWordLike: boolean | null;

    constructor(segment: string, index: uint32, isWordLike: boolean | null) {
        this.segment = segment;
        this.index = index;
        this.isWordLike = isWordLike;
    }
}

export class Segments {
    private readonly entries: SegmentData[];

    constructor(entries: owned<SegmentData[]>) {
        this.entries = move(entries);
    }

    containing(index: uint32): SegmentData | null {
        let i: uint32 = 0;
        while (i < this.entries.count) {
            const entry: borrow<SegmentData> = this.entries[i];
            const start = entry.index;
            let end: uint32 = start;
            if (i + 1 < this.entries.count) {
                end = this.entries[i + 1].index;
            } else {
                const segment = entry.segment;
                end = start + segment.offset16(segment.end);
            }
            if (index >= start && index < end) {
                return new SegmentData(entry.segment, entry.index, entry.isWordLike);
            }
            i += 1;
        }
        return null;
    }

    toArray(): SegmentData[] {
        let result: SegmentData[] = [];
        for (const entry of this.entries) {
            result.add(new SegmentData(entry.segment, entry.index, entry.isWordLike));
        }
        return move(result);
    }
}

export class SegmenterResolvedOptions {
    readonly locale: string;
    readonly granularity: string;

    constructor(locale: string, granularity: string) {
        this.locale = locale;
        this.granularity = granularity;
    }
}

function settings(locales: Slice<string>, options: SegmenterOptions | null): SegmenterResolvedOptions {
    const locale = selected(locales);
    if (options === null) return new SegmenterResolvedOptions(locale, "grapheme");
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid segmenter localeMatcher");
    }
    const granularity = options.granularity;
    if (granularity !== null && granularity !== "grapheme" && granularity !== "word"
        && granularity !== "sentence") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid segmenter granularity");
    }
    return new SegmenterResolvedOptions(locale, granularity ?? "grapheme");
}

export class Segmenter {
    private readonly settings: SegmenterResolvedOptions;

    constructor() {
        const tags = emptyLocales();
        this.settings = settings(tags, null);
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.settings = settings(tags, null);
    }

    constructor(locales: Slice<string>) {
        this.settings = settings(locales, null);
    }

    constructor(locales: string, options: SegmenterOptions) {
        const tags = oneLocale(locales);
        this.settings = settings(tags, options);
    }

    constructor(locales: Slice<string>, options: SegmenterOptions) {
        this.settings = settings(locales, options);
    }

    segment(text: string): Segments {
        const values = nativeSegments(intl(), this.settings.locale, this.settings.granularity, text);
        let result: SegmentData[] = [];
        const count = nativeSegmentCount(values);
        for (let i: uint32 = 0; i < count; i += 1) {
            result.add(new SegmentData(nativeSegmentText(values, i), nativeSegmentStart(values, i),
                nativeSegmentWord(values, i)));
        }
        return new Segments(move(result));
    }

    resolvedOptions(): SegmenterResolvedOptions {
        return new SegmenterResolvedOptions(this.settings.locale, this.settings.granularity);
    }
}
