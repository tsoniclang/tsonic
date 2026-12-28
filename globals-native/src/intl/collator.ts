import { emptyLocales, oneLocale } from "./options";
import { NativeIntl, intl } from "./icu";
import { selected } from "./values";

declare class NativeCollator implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeCollator(service: NativeIntl, locale: string, usage: string, collation: owned<string | null>): NativeCollator;
declare function nativeAttributes(handle: NativeCollator, sensitivity: string, numeric: owned<boolean | null>, punctuation: owned<boolean | null>, first: owned<string | null>): void;
declare function nativeNumeric(handle: NativeCollator): boolean;
declare function nativePunctuation(handle: NativeCollator): boolean;
declare function nativeFirst(handle: NativeCollator): string;
declare function nativeCollation(handle: NativeCollator): string;
declare function nativeCompare(handle: NativeCollator, a: string, b: string): int32;

export class CollatorOptions {
    localeMatcher: string | null;
    usage: string | null;
    sensitivity: string | null;
    ignorePunctuation: boolean | null;
    numeric: boolean | null;
    caseFirst: string | null;
    collation: string | null;

    constructor() {
        this.localeMatcher = null;
        this.usage = null;
        this.sensitivity = null;
        this.ignorePunctuation = null;
        this.numeric = null;
        this.caseFirst = null;
        this.collation = null;
    }
}

export class CollatorResolvedOptions {
    readonly locale: string;
    readonly usage: string;
    readonly sensitivity: string;
    readonly ignorePunctuation: boolean;
    readonly collation: string;
    readonly numeric: boolean;
    readonly caseFirst: string;

    constructor(
        locale: string,
        usage: string,
        sensitivity: string,
        ignorePunctuation: boolean,
        collation: string,
        numeric: boolean,
        caseFirst: string
    ) {
        this.locale = locale;
        this.usage = usage;
        this.sensitivity = sensitivity;
        this.ignorePunctuation = ignorePunctuation;
        this.collation = collation;
        this.numeric = numeric;
        this.caseFirst = caseFirst;
    }
}

class Settings {
    readonly locale: string;
    readonly usage: string;
    readonly sensitivity: string;
    readonly handle: NativeCollator;

    constructor(locales: Slice<string>, options: CollatorOptions | null) {
        this.locale = selected(locales);
        const optionLocaleMatcher = options === null ? null : options.localeMatcher;
        if (optionLocaleMatcher !== null && optionLocaleMatcher !== "lookup" && optionLocaleMatcher !== "best fit") {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid collator localeMatcher");
        }
        const optionUsage = options === null ? null : options.usage;
        if (optionUsage !== null && optionUsage !== "sort" && optionUsage !== "search") {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid collator usage");
        }
        const optionSensitivity = options === null ? null : options.sensitivity;
        if (optionSensitivity !== null && optionSensitivity !== "base" && optionSensitivity !== "accent"
            && optionSensitivity !== "case" && optionSensitivity !== "variant") {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid collator sensitivity");
        }
        const optionCaseFirst = options === null ? null : options.caseFirst;
        if (optionCaseFirst !== null && optionCaseFirst !== "upper" && optionCaseFirst !== "lower"
            && optionCaseFirst !== "false") {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid collator caseFirst");
        }
        this.usage = optionUsage === null ? "sort" : optionUsage;
        this.sensitivity = optionSensitivity === null ? "variant" : optionSensitivity;
        this.handle = nativeCollator(
            intl(),
            this.locale,
            this.usage,
            options === null ? null : options.collation
        );
        nativeAttributes(
            this.handle,
            this.sensitivity,
            options === null ? null : options.numeric,
            options === null ? null : options.ignorePunctuation,
            options === null ? null : options.caseFirst
        );
    }
}

export class Collator {
    private readonly settings: Settings;

    constructor() {
        const tags = emptyLocales();
        this.settings = new Settings(tags, null);
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.settings = new Settings(tags, null);
    }

    constructor(locales: Slice<string>) {
        this.settings = new Settings(locales, null);
    }

    constructor(locales: string, options: CollatorOptions) {
        const tags = oneLocale(locales);
        this.settings = new Settings(tags, options);
    }

    constructor(locales: Slice<string>, options: CollatorOptions) {
        this.settings = new Settings(locales, options);
    }

    compare(a: string, b: string): int32 {
        return nativeCompare(this.settings.handle, a, b);
    }

    resolvedOptions(): CollatorResolvedOptions {
        return new CollatorResolvedOptions(
            this.settings.locale,
            this.settings.usage,
            this.settings.sensitivity,
            nativePunctuation(this.settings.handle),
            nativeCollation(this.settings.handle),
            nativeNumeric(this.settings.handle),
            nativeFirst(this.settings.handle)
        );
    }
}
