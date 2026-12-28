// Owns DisplayNames, its options and resolved options over the platform Intl.DisplayNames.
import { oneLocale } from "./options";

declare class NativeDisplayNames implements ImplicitlyCopyable {
}

type NativeDisplayNamesOptions = {
    type: string,
    localeMatcher: string | null,
    style: string | null,
    fallback: string | null,
    languageDisplay: string | null
};

type NativeDisplayNamesResolved = {
    locale: string,
    style: string,
    type: string,
    fallback: string
};

declare function nativeCreateDisplayNames(
    locales: Slice<string>,
    options: NativeDisplayNamesOptions
): NativeDisplayNames;
declare function nativeDisplayNamesOf(display: NativeDisplayNames, code: string): string | null;
declare function nativeDisplayNamesResolvedOptions(
    display: NativeDisplayNames
): NativeDisplayNamesResolved;

export class DisplayNamesOptions {
    readonly type: string;
    localeMatcher: string | null;
    style: string | null;
    fallback: string | null;
    languageDisplay: string | null;

    constructor(optionsType: string) {
        this.type = optionsType;
        this.localeMatcher = null;
        this.style = null;
        this.fallback = null;
        this.languageDisplay = null;
    }
}

export class DisplayNamesResolvedOptions {
    readonly locale: string;
    readonly style: string;
    readonly type: string;
    readonly fallback: string;

    constructor(locale: string, style: string, type: string, fallback: string) {
        this.locale = locale;
        this.style = style;
        this.type = type;
        this.fallback = fallback;
    }
}

function checkedDisplayType(type: string): string {
    if (type !== "language" && type !== "region" && type !== "script"
        && type !== "currency" && type !== "calendar" && type !== "dateTimeField") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid display names type");
    }
    return type;
}

function displayNamesOptionsOf(options: DisplayNamesOptions): NativeDisplayNamesOptions {
    const type = checkedDisplayType(options.type);
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid display names localeMatcher");
    }
    const style = options.style;
    if (style !== null && style !== "long" && style !== "short" && style !== "narrow") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid display names style");
    }
    const fallback = options.fallback;
    if (fallback !== null && fallback !== "code" && fallback !== "none") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid display names fallback");
    }
    const languageDisplay = options.languageDisplay;
    if (languageDisplay !== null && languageDisplay !== "dialect"
        && languageDisplay !== "standard") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid display names languageDisplay");
    }
    return {
        type: type,
        localeMatcher: localeMatcher,
        style: style,
        fallback: fallback,
        languageDisplay: languageDisplay
    };
}

export class DisplayNames {
    private readonly handle: NativeDisplayNames;

    constructor(locales: string, options: DisplayNamesOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateDisplayNames(tags, displayNamesOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: DisplayNamesOptions) {
        this.handle = nativeCreateDisplayNames(locales, displayNamesOptionsOf(options));
    }

    of(code: string): string | null {
        return nativeDisplayNamesOf(this.handle, code);
    }

    resolvedOptions(): DisplayNamesResolvedOptions {
        const record = nativeDisplayNamesResolvedOptions(this.handle);
        return new DisplayNamesResolvedOptions(
            record.locale,
            record.style,
            record.type,
            record.fallback
        );
    }
}
