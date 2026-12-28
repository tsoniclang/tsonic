// Owns Locale and LocaleOptions over the platform Intl.Locale.
declare class NativeLocale implements ImplicitlyCopyable {
}

type NativeLocaleOptions = {
    calendar: string | null,
    collation: string | null,
    hourCycle: string | null,
    caseFirst: string | null,
    numeric: boolean | null,
    numberingSystem: string | null,
    language: string | null,
    script: string | null,
    region: string | null
};

declare function nativeCreateLocale(tag: string, options: NativeLocaleOptions): NativeLocale;
declare function nativeLocaleBaseName(locale: NativeLocale): string;
declare function nativeLocaleLanguage(locale: NativeLocale): string;
declare function nativeLocaleScript(locale: NativeLocale): string | null;
declare function nativeLocaleRegion(locale: NativeLocale): string | null;
declare function nativeLocaleCalendar(locale: NativeLocale): string | null;
declare function nativeLocaleCollation(locale: NativeLocale): string | null;
declare function nativeLocaleHourCycle(locale: NativeLocale): string | null;
declare function nativeLocaleCaseFirst(locale: NativeLocale): string | null;
declare function nativeLocaleNumeric(locale: NativeLocale): boolean | null;
declare function nativeLocaleNumberingSystem(locale: NativeLocale): string | null;
declare function nativeLocaleToString(locale: NativeLocale): string;
declare function nativeLocaleMaximize(locale: NativeLocale): NativeLocale;
declare function nativeLocaleMinimize(locale: NativeLocale): NativeLocale;

export class LocaleOptions {
    localeMatcher: string | null;
    calendar: string | null;
    collation: string | null;
    hourCycle: string | null;
    caseFirst: string | null;
    numeric: boolean | null;
    numberingSystem: string | null;
    language: string | null;
    script: string | null;
    region: string | null;

    constructor() {
        this.localeMatcher = null;
        this.calendar = null;
        this.collation = null;
        this.hourCycle = null;
        this.caseFirst = null;
        this.numeric = null;
        this.numberingSystem = null;
        this.language = null;
        this.script = null;
        this.region = null;
    }
}

function localeOptionsOf(options: LocaleOptions | null): NativeLocaleOptions {
    if (options === null) {
        return {
            calendar: null,
            collation: null,
            hourCycle: null,
            caseFirst: null,
            numeric: null,
            numberingSystem: null,
            language: null,
            script: null,
            region: null
        };
    }
    const hourCycle = options.hourCycle;
    if (hourCycle !== null && hourCycle !== "h11" && hourCycle !== "h12"
        && hourCycle !== "h23" && hourCycle !== "h24") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid locale hourCycle");
    }
    const caseFirst = options.caseFirst;
    if (caseFirst !== null && caseFirst !== "upper" && caseFirst !== "lower"
        && caseFirst !== "false") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid locale caseFirst");
    }
    return {
        calendar: options.calendar,
        collation: options.collation,
        hourCycle: hourCycle,
        caseFirst: caseFirst,
        numeric: options.numeric,
        numberingSystem: options.numberingSystem,
        language: options.language,
        script: options.script,
        region: options.region
    };
}

export class Locale {
    private readonly handle: NativeLocale;

    constructor(tag: string) {
        this.handle = nativeCreateLocale(tag, localeOptionsOf(null));
    }

    constructor(tag: string, options: LocaleOptions) {
        this.handle = nativeCreateLocale(tag, localeOptionsOf(options));
    }

    private constructor(handle: NativeLocale) {
        this.handle = handle;
    }

    baseName(): string {
        return nativeLocaleBaseName(this.handle);
    }

    language(): string {
        return nativeLocaleLanguage(this.handle);
    }

    script(): string | null {
        return nativeLocaleScript(this.handle);
    }

    region(): string | null {
        return nativeLocaleRegion(this.handle);
    }

    calendar(): string | null {
        return nativeLocaleCalendar(this.handle);
    }

    collation(): string | null {
        return nativeLocaleCollation(this.handle);
    }

    hourCycle(): string | null {
        return nativeLocaleHourCycle(this.handle);
    }

    caseFirst(): string | null {
        return nativeLocaleCaseFirst(this.handle);
    }

    numeric(): boolean | null {
        return nativeLocaleNumeric(this.handle);
    }

    numberingSystem(): string | null {
        return nativeLocaleNumberingSystem(this.handle);
    }

    toString(): string {
        return nativeLocaleToString(this.handle);
    }

    maximize(): Locale {
        return new Locale(nativeLocaleMaximize(this.handle));
    }

    minimize(): Locale {
        return new Locale(nativeLocaleMinimize(this.handle));
    }
}
