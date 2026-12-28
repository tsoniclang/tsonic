// Owns Segmenter, SegmentData, Segments, options and resolved options over Intl.Segmenter.
import { emptyLocales, oneLocale } from "./options";

declare class NativeSegmenter implements ImplicitlyCopyable {
}

type NativeSegmenterOptions = {
    localeMatcher: string | null,
    granularity: string | null
};

type NativeSegmentData = {
    segment: string,
    index: uint32,
    isWordLike: boolean | null
};

type NativeSegmenterResolved = {
    locale: string,
    granularity: string
};

declare function nativeCreateSegmenter(
    locales: Slice<string>,
    options: NativeSegmenterOptions
): NativeSegmenter;
declare function nativeSegmenterSegment(
    segmenter: NativeSegmenter,
    text: string
): NativeSegmentData[];
declare function nativeSegmenterResolvedOptions(
    segmenter: NativeSegmenter
): NativeSegmenterResolved;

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

function segmenterOptionsOf(options: SegmenterOptions | null): NativeSegmenterOptions {
    if (options === null) {
        return {
            localeMatcher: null,
            granularity: null
        };
    }
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid segmenter localeMatcher");
    }
    const granularity = options.granularity;
    if (granularity !== null && granularity !== "grapheme" && granularity !== "word"
        && granularity !== "sentence") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid segmenter granularity");
    }
    return {
        localeMatcher: localeMatcher,
        granularity: granularity
    };
}

function segmentDataFromNative(records: Slice<NativeSegmentData>): SegmentData[] {
    let result: SegmentData[] = [];
    for (const record of records) {
        result.add(new SegmentData(record.segment, record.index, record.isWordLike));
    }
    return move(result);
}

export class Segmenter {
    private readonly handle: NativeSegmenter;

    constructor() {
        const tags = emptyLocales();
        this.handle = nativeCreateSegmenter(tags, segmenterOptionsOf(null));
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateSegmenter(tags, segmenterOptionsOf(null));
    }

    constructor(locales: Slice<string>) {
        this.handle = nativeCreateSegmenter(locales, segmenterOptionsOf(null));
    }

    constructor(locales: string, options: SegmenterOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateSegmenter(tags, segmenterOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: SegmenterOptions) {
        this.handle = nativeCreateSegmenter(locales, segmenterOptionsOf(options));
    }

    segment(text: string): Segments {
        const entries = segmentDataFromNative(nativeSegmenterSegment(this.handle, text));
        return new Segments(move(entries));
    }

    resolvedOptions(): SegmenterResolvedOptions {
        const record = nativeSegmenterResolvedOptions(this.handle);
        return new SegmenterResolvedOptions(record.locale, record.granularity);
    }
}
