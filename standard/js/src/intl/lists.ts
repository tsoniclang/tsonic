import { IntlPart, selected } from "./values";
import { NativeParts, parts, text } from "./parts";
import { NativeIntl, intl } from "./icu";
import { emptyLocales, oneLocale } from "./options";

declare function nativeList(service: NativeIntl, locale: string, type: string, style: string, items: Slice<string>): NativeParts;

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

function listFormatSettingsOf(locale: string, options: ListFormatOptions | null): ListFormatResolvedOptions {
    if (options === null) {
        return new ListFormatResolvedOptions(locale, "conjunction", "long");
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
    return new ListFormatResolvedOptions(locale, type ?? "conjunction", style ?? "long");
}

export class ListFormat {
    private readonly settings: ListFormatResolvedOptions;

    constructor() {
        const tags = emptyLocales();
        this.settings = listFormatSettingsOf(selected(tags), null);
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.settings = listFormatSettingsOf(selected(tags), null);
    }

    constructor(locales: Slice<string>) {
        this.settings = listFormatSettingsOf(selected(locales), null);
    }

    constructor(locales: string, options: ListFormatOptions) {
        const tags = oneLocale(locales);
        this.settings = listFormatSettingsOf(selected(tags), options);
    }

    constructor(locales: Slice<string>, options: ListFormatOptions) {
        this.settings = listFormatSettingsOf(selected(locales), options);
    }

    format(items: Slice<string>): string {
        return text(this.render(items));
    }

    formatToParts(items: Slice<string>): IntlPart[] {
        return parts(this.render(items));
    }

    resolvedOptions(): ListFormatResolvedOptions {
        return new ListFormatResolvedOptions(this.settings.locale, this.settings.type, this.settings.style);
    }

    private render(items: Slice<string>): NativeParts {
        return nativeList(intl(), this.settings.locale, this.settings.type, this.settings.style, items);
    }
}
