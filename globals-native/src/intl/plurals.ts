import { NativeIntl, intl } from "./icu";
import { emptyLocales, oneLocale } from "./options";
import { selected } from "./values";
import { Digits } from "./digits";

declare class NativePlural implements ImplicitlyCopyable { private constructor(); }
declare function nativePluralLocale(service: NativeIntl, locale: string): string;
declare function nativePlural(service: NativeIntl, locale: string, type: string, skeleton: string): NativePlural;
declare function nativeSelect(handle: NativePlural, value: float64): string;
declare function nativeSelectRange(handle: NativePlural, start: float64, end: float64): string;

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

class Settings {
    readonly locale: string;
    readonly type: string;
    readonly digits: Digits;
    readonly handle: NativePlural;

    constructor(locales: Slice<string>, options: PluralRulesOptions) {
        if (options.localeMatcher !== null && options.localeMatcher !== "lookup" && options.localeMatcher !== "best fit") {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid plural rules localeMatcher");
        }
        if (options.type !== null && options.type !== "cardinal" && options.type !== "ordinal") {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid plural rules type");
        }
        this.locale = nativePluralLocale(intl(), selected(locales));
        this.type = options.type ?? "cardinal";
        this.digits = new Digits(options.minimumIntegerDigits, options.minimumFractionDigits, options.maximumFractionDigits, options.minimumSignificantDigits, options.maximumSignificantDigits);
        this.handle = nativePlural(intl(), this.locale, this.type, this.digits.skeleton() + " rounding-mode-half-up");
    }
}

export class PluralRules {
    private readonly settings: Settings;

    constructor() {
        this.settings = new Settings(emptyLocales(), new PluralRulesOptions());
    }

    constructor(locales: string) {
        this.settings = new Settings(oneLocale(locales), new PluralRulesOptions());
    }

    constructor(locales: Slice<string>) {
        this.settings = new Settings(locales, new PluralRulesOptions());
    }

    constructor(locales: string, options: PluralRulesOptions) {
        this.settings = new Settings(oneLocale(locales), options);
    }

    constructor(locales: Slice<string>, options: PluralRulesOptions) {
        this.settings = new Settings(locales, options);
    }

    select(value: float64): string {
        return nativeSelect(this.settings.handle, value);
    }

    selectRange(start: float64, end: float64): string {
        return nativeSelectRange(this.settings.handle, start, end);
    }

    resolvedOptions(): PluralRulesResolvedOptions {
        return new PluralRulesResolvedOptions(
            this.settings.locale,
            this.settings.type,
            this.settings.digits.minimumIntegerDigits,
            this.settings.digits.minimumFractionDigits,
            this.settings.digits.maximumFractionDigits,
            this.settings.digits.minimumSignificantDigits,
            this.settings.digits.maximumSignificantDigits
        );
    }
}
