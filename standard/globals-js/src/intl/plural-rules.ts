// Owns PluralRules, its options and resolved options over the platform Intl.PluralRules.
import { emptyLocales, oneLocale } from "./options";

declare class NativePluralRules implements ImplicitlyCopyable {
}

type NativePluralRulesOptions = {
    localeMatcher: string | null,
    type: string | null,
    minimumIntegerDigits: int32 | null,
    minimumFractionDigits: int32 | null,
    maximumFractionDigits: int32 | null,
    minimumSignificantDigits: int32 | null,
    maximumSignificantDigits: int32 | null
};

type NativePluralResolved = {
    locale: string,
    type: string,
    minimumIntegerDigits: int32,
    minimumFractionDigits: int32 | null,
    maximumFractionDigits: int32 | null,
    minimumSignificantDigits: int32 | null,
    maximumSignificantDigits: int32 | null
};

declare function nativeCreatePluralRules(
    locales: Slice<string>,
    options: NativePluralRulesOptions
): NativePluralRules;
declare function nativePluralRulesSelect(plural: NativePluralRules, value: float64): string;
declare function nativePluralRulesSelectRange(
    plural: NativePluralRules,
    start: float64,
    end: float64
): string;
declare function nativePluralRulesResolvedOptions(
    plural: NativePluralRules
): NativePluralResolved;

export class PluralRulesOptions {
    localeMatcher: string | null;
    type: string | null;
    minimumIntegerDigits: int32 | null;
    minimumFractionDigits: int32 | null;
    maximumFractionDigits: int32 | null;
    minimumSignificantDigits: int32 | null;
    maximumSignificantDigits: int32 | null;

    constructor() {
        this.localeMatcher = null;
        this.type = null;
        this.minimumIntegerDigits = null;
        this.minimumFractionDigits = null;
        this.maximumFractionDigits = null;
        this.minimumSignificantDigits = null;
        this.maximumSignificantDigits = null;
    }
}

export class PluralRulesResolvedOptions {
    readonly locale: string;
    readonly type: string;
    readonly minimumIntegerDigits: int32;
    readonly minimumFractionDigits: int32 | null;
    readonly maximumFractionDigits: int32 | null;
    readonly minimumSignificantDigits: int32 | null;
    readonly maximumSignificantDigits: int32 | null;

    constructor(
        locale: string,
        type: string,
        minimumIntegerDigits: int32,
        minimumFractionDigits: int32 | null,
        maximumFractionDigits: int32 | null,
        minimumSignificantDigits: int32 | null,
        maximumSignificantDigits: int32 | null
    ) {
        this.locale = locale;
        this.type = type;
        this.minimumIntegerDigits = minimumIntegerDigits;
        this.minimumFractionDigits = minimumFractionDigits;
        this.maximumFractionDigits = maximumFractionDigits;
        this.minimumSignificantDigits = minimumSignificantDigits;
        this.maximumSignificantDigits = maximumSignificantDigits;
    }
}

function pluralRulesOptionsOf(options: PluralRulesOptions | null): NativePluralRulesOptions {
    if (options === null) {
        return {
            localeMatcher: null,
            type: null,
            minimumIntegerDigits: null,
            minimumFractionDigits: null,
            maximumFractionDigits: null,
            minimumSignificantDigits: null,
            maximumSignificantDigits: null
        };
    }
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid plural rules localeMatcher");
    }
    const type = options.type;
    if (type !== null && type !== "cardinal" && type !== "ordinal") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid plural rules type");
    }
    return {
        localeMatcher: localeMatcher,
        type: type,
        minimumIntegerDigits: options.minimumIntegerDigits,
        minimumFractionDigits: options.minimumFractionDigits,
        maximumFractionDigits: options.maximumFractionDigits,
        minimumSignificantDigits: options.minimumSignificantDigits,
        maximumSignificantDigits: options.maximumSignificantDigits
    };
}

export class PluralRules {
    private readonly handle: NativePluralRules;

    constructor() {
        const tags = emptyLocales();
        this.handle = nativeCreatePluralRules(tags, pluralRulesOptionsOf(null));
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.handle = nativeCreatePluralRules(tags, pluralRulesOptionsOf(null));
    }

    constructor(locales: Slice<string>) {
        this.handle = nativeCreatePluralRules(locales, pluralRulesOptionsOf(null));
    }

    constructor(locales: string, options: PluralRulesOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreatePluralRules(tags, pluralRulesOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: PluralRulesOptions) {
        this.handle = nativeCreatePluralRules(locales, pluralRulesOptionsOf(options));
    }

    select(value: float64): string {
        return nativePluralRulesSelect(this.handle, value);
    }

    selectRange(start: float64, end: float64): string {
        return nativePluralRulesSelectRange(this.handle, start, end);
    }

    resolvedOptions(): PluralRulesResolvedOptions {
        const record = nativePluralRulesResolvedOptions(this.handle);
        return new PluralRulesResolvedOptions(
            record.locale,
            record.type,
            record.minimumIntegerDigits,
            record.minimumFractionDigits,
            record.maximumFractionDigits,
            record.minimumSignificantDigits,
            record.maximumSignificantDigits
        );
    }
}
