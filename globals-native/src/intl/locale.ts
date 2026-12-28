import { nativeOverride } from "./tags";
// Locale identifiers are private ICU strings. Only language tags leave this module.
import { NativeIntl, intl } from "./icu";
declare function nativeLocale(service: NativeIntl, tag: string): string;
declare function nativeLocaleTag(service: NativeIntl, locale: string): string;
declare function nativeBase(service: NativeIntl, locale: string): string;
declare function nativeLanguage(service: NativeIntl, locale: string): string;
declare function nativeScript(service: NativeIntl, locale: string): string | null;
declare function nativeRegion(service: NativeIntl, locale: string): string | null;
declare function nativeLikely(service: NativeIntl, locale: string, add: boolean): string;
declare function nativeKeyword(service: NativeIntl, locale: string, key: string): string | null;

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

function option(locale: string, key: string, value: string | null): string {
    return value === null ? locale : nativeOverride(intl(), locale, key, value);
}

function configured(tag: string, options: LocaleOptions): string {
    let id = nativeLocale(intl(), tag);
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
    id = option(id, "Language", options.language);
    id = option(id, "Script", options.script);
    id = option(id, "Region", options.region);
    id = option(id, "ca", options.calendar);
    id = option(id, "co", options.collation);
    id = option(id, "hc", options.hourCycle);
    id = option(id, "kf", options.caseFirst);
    id = option(id, "nu", options.numberingSystem);
    const numeric = options.numeric;
    if (numeric !== null) id = nativeOverride(intl(), id, "kn", numeric ? "true" : "false");
    return id;
}

export class Locale {
    private readonly id: string;

    constructor(tag: string) {
        this.id = nativeLocale(intl(), tag);
    }

    constructor(tag: string, options: LocaleOptions) {
        this.id = configured(tag, options);
    }

    baseName(): string {
        return nativeBase(intl(), this.id);
    }

    language(): string {
        return nativeLanguage(intl(), this.id);
    }

    script(): string | null {
        return nativeScript(intl(), this.id);
    }

    region(): string | null {
        return nativeRegion(intl(), this.id);
    }

    calendar(): string | null {
        return nativeKeyword(intl(), this.id, "ca");
    }

    collation(): string | null {
        return nativeKeyword(intl(), this.id, "co");
    }

    hourCycle(): string | null {
        return nativeKeyword(intl(), this.id, "hc");
    }

    caseFirst(): string | null {
        return nativeKeyword(intl(), this.id, "kf");
    }

    numeric(): boolean | null {
        return (nativeKeyword(intl(), this.id, "kn") ?? "") === "true";
    }

    numberingSystem(): string | null {
        return nativeKeyword(intl(), this.id, "nu");
    }

    toString(): string {
        return nativeLocaleTag(intl(), this.id);
    }

    maximize(): Locale {
        return new Locale(nativeLikely(intl(), this.id, true));
    }

    minimize(): Locale {
        return new Locale(nativeLikely(intl(), this.id, false));
    }
}
