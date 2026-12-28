// Owns ListFormat, its options and resolved options over the platform Intl.ListFormat.
import { IntlPart, partsFromNative } from "./parts";
import type { NativeIntlPart } from "./parts";
import { emptyLocales, oneLocale } from "./options";

declare class NativeListFormat implements ImplicitlyCopyable {
}

type NativeListFormatOptions = {
    localeMatcher: string | null,
    type: string | null,
    style: string | null
};

type NativeListResolved = {
    locale: string,
    type: string,
    style: string
};

declare function nativeCreateListFormat(
    locales: Slice<string>,
    options: NativeListFormatOptions
): NativeListFormat;
declare function nativeListFormatFormat(
    formatter: NativeListFormat,
    items: Slice<string>
): string;
declare function nativeListFormatFormatToParts(
    formatter: NativeListFormat,
    items: Slice<string>
): NativeIntlPart[];
declare function nativeListFormatResolvedOptions(
    formatter: NativeListFormat
): NativeListResolved;

export class ListFormatOptions {
    localeMatcher: string | null;
    type: string | null;
    style: string | null;

    constructor() {
        this.localeMatcher = null;
        this.type = null;
        this.style = null;
    }
}

export class ListFormatResolvedOptions {
    readonly locale: string;
    readonly type: string;
    readonly style: string;

    constructor(locale: string, type: string, style: string) {
        this.locale = locale;
        this.type = type;
        this.style = style;
    }
}

function listFormatOptionsOf(options: ListFormatOptions | null): NativeListFormatOptions {
    if (options === null) {
        return {
            localeMatcher: null,
            type: null,
            style: null
        };
    }
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid list format localeMatcher");
    }
    const type = options.type;
    if (type !== null && type !== "conjunction" && type !== "disjunction"
        && type !== "unit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid list format type");
    }
    const style = options.style;
    if (style !== null && style !== "long" && style !== "short" && style !== "narrow") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid list format style");
    }
    return {
        localeMatcher: localeMatcher,
        type: type,
        style: style
    };
}

export class ListFormat {
    private readonly handle: NativeListFormat;

    constructor() {
        const tags = emptyLocales();
        this.handle = nativeCreateListFormat(tags, listFormatOptionsOf(null));
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateListFormat(tags, listFormatOptionsOf(null));
    }

    constructor(locales: Slice<string>) {
        this.handle = nativeCreateListFormat(locales, listFormatOptionsOf(null));
    }

    constructor(locales: string, options: ListFormatOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateListFormat(tags, listFormatOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: ListFormatOptions) {
        this.handle = nativeCreateListFormat(locales, listFormatOptionsOf(options));
    }

    format(items: Slice<string>): string {
        return nativeListFormatFormat(this.handle, items);
    }

    formatToParts(items: Slice<string>): IntlPart[] {
        return partsFromNative(nativeListFormatFormatToParts(this.handle, items));
    }

    resolvedOptions(): ListFormatResolvedOptions {
        const record = nativeListFormatResolvedOptions(this.handle);
        return new ListFormatResolvedOptions(record.locale, record.type, record.style);
    }
}
