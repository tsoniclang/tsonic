import { NativeIntl, intl } from "./icu";
import { IntlPart, selected } from "./values";
import { NativeParts, parts, text } from "./parts";
import { emptyLocales, oneLocale } from "./options";

declare class NativeRelative implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeRelative(service: NativeIntl, locale: string, style: string): NativeRelative;
declare function nativeRender(handle: NativeRelative, numeric: string, value: float64, unit: string): NativeParts;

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

function relativeTimeSettingsOf(
    locales: Slice<string>,
    options: RelativeTimeFormatOptions | null
): RelativeTimeFormatResolvedOptions {
    if (options === null) {
        return new RelativeTimeFormatResolvedOptions(selected(locales), "always", "long");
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
    return new RelativeTimeFormatResolvedOptions(
        selected(locales),
        numeric ?? "always",
        style ?? "long"
    );
}

function checkedRelativeUnit(unit: string): string {
    if (unit !== "year" && unit !== "quarter" && unit !== "month" && unit !== "week"
        && unit !== "day" && unit !== "hour" && unit !== "minute" && unit !== "second") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid relative time unit");
    }
    return unit;
}

export class RelativeTimeFormat {
    private readonly settings: RelativeTimeFormatResolvedOptions;
    private readonly handle: NativeRelative;

    constructor() {
        this.settings = relativeTimeSettingsOf(emptyLocales(), null);
        this.handle = nativeRelative(intl(), this.settings.locale, this.settings.style);
    }

    constructor(locales: string) {
        this.settings = relativeTimeSettingsOf(oneLocale(locales), null);
        this.handle = nativeRelative(intl(), this.settings.locale, this.settings.style);
    }

    constructor(locales: Slice<string>) {
        this.settings = relativeTimeSettingsOf(locales, null);
        this.handle = nativeRelative(intl(), this.settings.locale, this.settings.style);
    }

    constructor(locales: string, options: RelativeTimeFormatOptions) {
        this.settings = relativeTimeSettingsOf(oneLocale(locales), options);
        this.handle = nativeRelative(intl(), this.settings.locale, this.settings.style);
    }

    constructor(locales: Slice<string>, options: RelativeTimeFormatOptions) {
        this.settings = relativeTimeSettingsOf(locales, options);
        this.handle = nativeRelative(intl(), this.settings.locale, this.settings.style);
    }

    format(value: float64, unit: string): string {
        const checked = checkedRelativeUnit(unit);
        return text(nativeRender(this.handle, this.settings.numeric, value, checked));
    }

    formatToParts(value: float64, unit: string): IntlPart[] {
        const checked = checkedRelativeUnit(unit);
        return parts(nativeRender(this.handle, this.settings.numeric, value, checked));
    }

    resolvedOptions(): RelativeTimeFormatResolvedOptions {
        return new RelativeTimeFormatResolvedOptions(this.settings.locale, this.settings.numeric, this.settings.style);
    }
}
