// Owns RelativeTimeFormat, its options and resolved options over the platform Intl.RelativeTimeFormat.
import { IntlPart, partsFromNative } from "./parts";
import type { NativeIntlPart } from "./parts";
import { emptyLocales, oneLocale } from "./options";

declare class NativeRelativeTimeFormat implements ImplicitlyCopyable {
}

type NativeRelativeTimeFormatOptions = {
    localeMatcher: string | null,
    numeric: string | null,
    style: string | null
};

type NativeRelativeTimeResolved = {
    locale: string,
    numeric: string,
    style: string
};

declare function nativeCreateRelativeTimeFormat(
    locales: Slice<string>,
    options: NativeRelativeTimeFormatOptions
): NativeRelativeTimeFormat;
declare function nativeRelativeTimeFormatFormat(
    formatter: NativeRelativeTimeFormat,
    value: float64,
    unit: string
): string;
declare function nativeRelativeTimeFormatFormatToParts(
    formatter: NativeRelativeTimeFormat,
    value: float64,
    unit: string
): NativeIntlPart[];
declare function nativeRelativeTimeFormatResolvedOptions(
    formatter: NativeRelativeTimeFormat
): NativeRelativeTimeResolved;

export class RelativeTimeFormatOptions {
    localeMatcher: string | null;
    numeric: string | null;
    style: string | null;

    constructor() {
        this.localeMatcher = null;
        this.numeric = null;
        this.style = null;
    }
}

export class RelativeTimeFormatResolvedOptions {
    readonly locale: string;
    readonly numeric: string;
    readonly style: string;

    constructor(locale: string, numeric: string, style: string) {
        this.locale = locale;
        this.numeric = numeric;
        this.style = style;
    }
}

function relativeTimeOptionsOf(
    options: RelativeTimeFormatOptions | null
): NativeRelativeTimeFormatOptions {
    if (options === null) {
        return {
            localeMatcher: null,
            numeric: null,
            style: null
        };
    }
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid relative time format localeMatcher");
    }
    const numeric = options.numeric;
    if (numeric !== null && numeric !== "always" && numeric !== "auto") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid relative time format numeric");
    }
    const style = options.style;
    if (style !== null && style !== "long" && style !== "short" && style !== "narrow") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid relative time format style");
    }
    return {
        localeMatcher: localeMatcher,
        numeric: numeric,
        style: style
    };
}

function checkedRelativeUnit(unit: string): string {
    if (unit !== "year" && unit !== "quarter" && unit !== "month" && unit !== "week"
        && unit !== "day" && unit !== "hour" && unit !== "minute" && unit !== "second") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid relative time unit");
    }
    return unit;
}

export class RelativeTimeFormat {
    private readonly handle: NativeRelativeTimeFormat;

    constructor() {
        const tags = emptyLocales();
        this.handle = nativeCreateRelativeTimeFormat(tags, relativeTimeOptionsOf(null));
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateRelativeTimeFormat(tags, relativeTimeOptionsOf(null));
    }

    constructor(locales: Slice<string>) {
        this.handle = nativeCreateRelativeTimeFormat(locales, relativeTimeOptionsOf(null));
    }

    constructor(locales: string, options: RelativeTimeFormatOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateRelativeTimeFormat(tags, relativeTimeOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: RelativeTimeFormatOptions) {
        this.handle = nativeCreateRelativeTimeFormat(locales, relativeTimeOptionsOf(options));
    }

    format(value: float64, unit: string): string {
        const checked = checkedRelativeUnit(unit);
        return nativeRelativeTimeFormatFormat(this.handle, value, checked);
    }

    formatToParts(value: float64, unit: string): IntlPart[] {
        const checked = checkedRelativeUnit(unit);
        return partsFromNative(
            nativeRelativeTimeFormatFormatToParts(this.handle, value, checked)
        );
    }

    resolvedOptions(): RelativeTimeFormatResolvedOptions {
        const record = nativeRelativeTimeFormatResolvedOptions(this.handle);
        return new RelativeTimeFormatResolvedOptions(record.locale, record.numeric, record.style);
    }
}
