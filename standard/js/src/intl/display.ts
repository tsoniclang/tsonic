// Owns DisplayNames, its options and resolved options for ICU display labels.
import { NativeIntl, intl } from "./icu";
import { selected } from "./values";
import { oneLocale } from "./options";

declare class NativeNames implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeNames(service: NativeIntl, locale: string, style: string, languageDisplay: string): NativeNames;
declare function nativeDisplay(handle: NativeNames, type: string, fallback: string, code: string): string | null;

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

function settings(locales: Slice<string>, options: DisplayNamesOptions): DisplayNamesResolvedOptions {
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
    return new DisplayNamesResolvedOptions(selected(locales), style ?? "long", type, fallback ?? "code");
}

function names(settings: DisplayNamesResolvedOptions, options: DisplayNamesOptions): NativeNames {
    return nativeNames(intl(), settings.locale, settings.style, options.languageDisplay ?? "dialect");
}

export class DisplayNames {
    private readonly settings: DisplayNamesResolvedOptions;
    private readonly handle: NativeNames;

    constructor(locales: string, options: DisplayNamesOptions) {
        const tags = oneLocale(locales);
        this.settings = settings(tags, options);
        this.handle = names(this.settings, options);
    }

    constructor(locales: Slice<string>, options: DisplayNamesOptions) {
        this.settings = settings(locales, options);
        this.handle = names(this.settings, options);
    }

    of(code: string): string | null {
        return nativeDisplay(this.handle, this.settings.type, this.settings.fallback, code);
    }

    resolvedOptions(): DisplayNamesResolvedOptions {
        return new DisplayNamesResolvedOptions(
            this.settings.locale,
            this.settings.style,
            this.settings.type,
            this.settings.fallback
        );
    }
}
