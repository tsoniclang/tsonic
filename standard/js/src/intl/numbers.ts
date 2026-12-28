import { nativeSystem } from "./tags";
import { NativeIntl, intl } from "./icu";
import { Digits, repeat } from "./digits";
import { IntlPart, selected } from "./values";
import { NativeParts, parts } from "./parts";
import { emptyLocales, oneLocale } from "./options";

export class NumberFormatOptions {
    localeMatcher: string | null;
    style: string | null;
    currency: string | null;
    currencyDisplay: string | null;
    currencySign: string | null;
    unit: string | null;
    unitDisplay: string | null;
    notation: string | null;
    compactDisplay: string | null;
    signDisplay: string | null;
    useGrouping: boolean | null;
    minimumIntegerDigits: int32 | null;
    minimumFractionDigits: int32 | null;
    maximumFractionDigits: int32 | null;
    minimumSignificantDigits: int32 | null;
    maximumSignificantDigits: int32 | null;
    roundingMode: string | null;
    roundingIncrement: int32 | null;

    constructor() {
        this.localeMatcher = null;
        this.style = null;
        this.currency = null;
        this.currencyDisplay = null;
        this.currencySign = null;
        this.unit = null;
        this.unitDisplay = null;
        this.notation = null;
        this.compactDisplay = null;
        this.signDisplay = null;
        this.useGrouping = null;
        this.minimumIntegerDigits = null;
        this.minimumFractionDigits = null;
        this.maximumFractionDigits = null;
        this.minimumSignificantDigits = null;
        this.maximumSignificantDigits = null;
        this.roundingMode = null;
        this.roundingIncrement = null;
    }
}

export class NumberResolvedOptions {
    readonly locale: string;
    readonly numberingSystem: string;
    readonly style: string;
    readonly currency: string | null;
    readonly unit: string | null;
    readonly notation: string;
    readonly minimumIntegerDigits: int32;
    readonly minimumFractionDigits: int32 | null;
    readonly maximumFractionDigits: int32 | null;
    readonly minimumSignificantDigits: int32 | null;
    readonly maximumSignificantDigits: int32 | null;

    constructor(
        locale: string,
        numberingSystem: string,
        style: string,
        currency: string | null,
        unit: string | null,
        notation: string,
        minimumIntegerDigits: int32,
        minimumFractionDigits: int32 | null,
        maximumFractionDigits: int32 | null,
        minimumSignificantDigits: int32 | null,
        maximumSignificantDigits: int32 | null
    ) {
        this.locale = locale;
        this.numberingSystem = numberingSystem;
        this.style = style;
        this.currency = currency;
        this.unit = unit;
        this.notation = notation;
        this.minimumIntegerDigits = minimumIntegerDigits;
        this.minimumFractionDigits = minimumFractionDigits;
        this.maximumFractionDigits = maximumFractionDigits;
        this.minimumSignificantDigits = minimumSignificantDigits;
        this.maximumSignificantDigits = maximumSignificantDigits;
    }
}

function validateLocaleMatcher(options: NumberFormatOptions): void {
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format localeMatcher");
    }
}

function validateStyle(options: NumberFormatOptions): void {
    const style = options.style;
    if (style !== null && style !== "decimal" && style !== "percent"
        && style !== "currency" && style !== "unit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format style");
    }
    if (style !== null && style === "currency" && options.currency === null) {
        throw new Error("ERR_INVALID_ARG_VALUE: currency is required for currency style");
    }
    if (style !== null && style === "unit" && options.unit === null) {
        throw new Error("ERR_INVALID_ARG_VALUE: unit is required for unit style");
    }
    const currencyDisplay = options.currencyDisplay;
    if (currencyDisplay !== null && currencyDisplay !== "code" && currencyDisplay !== "symbol"
        && currencyDisplay !== "narrowSymbol" && currencyDisplay !== "name") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format currencyDisplay");
    }
    const currencySign = options.currencySign;
    if (currencySign !== null && currencySign !== "standard" && currencySign !== "accounting") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format currencySign");
    }
    const unitDisplay = options.unitDisplay;
    if (unitDisplay !== null && unitDisplay !== "short" && unitDisplay !== "narrow"
        && unitDisplay !== "long") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format unitDisplay");
    }
}

function validateNotation(options: NumberFormatOptions): void {
    const notation = options.notation;
    if (notation !== null && notation !== "standard" && notation !== "scientific"
        && notation !== "engineering" && notation !== "compact") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format notation");
    }
    const compactDisplay = options.compactDisplay;
    if (compactDisplay !== null && compactDisplay !== "short" && compactDisplay !== "long") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format compactDisplay");
    }
    const signDisplay = options.signDisplay;
    if (signDisplay !== null && signDisplay !== "auto" && signDisplay !== "always"
        && signDisplay !== "never" && signDisplay !== "exceptZero"
        && signDisplay !== "negative") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format signDisplay");
    }
}

function validateRounding(options: NumberFormatOptions): void {
    const roundingMode = options.roundingMode;
    if (roundingMode !== null && roundingMode !== "ceil" && roundingMode !== "floor"
        && roundingMode !== "expand" && roundingMode !== "trunc"
        && roundingMode !== "halfCeil" && roundingMode !== "halfFloor"
        && roundingMode !== "halfExpand" && roundingMode !== "halfTrunc"
        && roundingMode !== "halfEven") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format roundingMode");
    }
}

function validate(options: NumberFormatOptions): void {
    validateLocaleMatcher(options);
    validateStyle(options);
    validateNotation(options);
    validateRounding(options);
}

declare class NativeNumber implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeCurrencyDigits(service: NativeIntl, code: string): int32;
declare function nativeUnitName(unit: string): void;
declare function nativeNumber(service: NativeIntl, locale: string, spec: string): NativeNumber;
declare function nativeFormatNumber(handle: NativeNumber, value: float64): string;
declare function nativeFormatRange(handle: NativeNumber, start: float64, end: float64): string;
declare function nativeRender(handle: NativeNumber, value: float64, unit: boolean): NativeParts;
declare function nativeRange(handle: NativeNumber, start: float64, end: float64, unit: boolean): NativeParts;

function currencyCode(code: string): string {
    if (code.byteCount !== 3) throw new Error("ERR_INVALID_ARG_VALUE: Invalid currency code");
    for (const c of code) {
        if ((c < "a".code || c > "z".code) && (c < "A".code || c > "Z".code)) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid currency code");
        }
    }
    return code.upper();
}

function unitSpec(options: NumberFormatOptions, currency: string | null, unit: string | null): string {
    if (currency !== null) {
        const kind = options.currencyDisplay ?? "symbol";
        const width = kind === "code" ? "iso-code" : kind === "narrowSymbol" ? "narrow"
            : kind === "name" ? "full-name" : "short";
        return " currency/" + currency + " unit-width-" + width;
    }
    if (unit !== null) {
        const display = options.unitDisplay ?? "short";
        const width = display === "long" ? "full-name" : display;
        return " unit/" + unit + " unit-width-" + width;
    }
    return (options.style ?? "decimal") === "percent" ? " percent scale/100" : "";
}

function rounding(mode: string): string {
    if (mode === "ceil") return "ceiling";
    if (mode === "floor") return "floor";
    if (mode === "expand") return "up";
    if (mode === "trunc") return "down";
    if (mode === "halfCeil") return "half-ceiling";
    if (mode === "halfFloor") return "half-floor";
    if (mode === "halfTrunc") return "half-down";
    if (mode === "halfEven") return "half-even";
    return "half-up";
}

function sign(options: NumberFormatOptions): string {
    const display = options.signDisplay ?? "auto";
    const accounting = (options.style ?? "decimal") === "currency" && (options.currencySign ?? "standard") === "accounting";
    if (display === "never") return "never";
    const prefix = accounting ? "accounting-" : "";
    if (display === "always") return prefix + "always";
    if (display === "exceptZero") return prefix + "except-zero";
    if (display === "negative") return prefix + "negative";
    return accounting ? "accounting" : "auto";
}

function increment(value: int32, scale: int32): string {
    if (value !== 2 && value !== 5 && value !== 10 && value !== 20 && value !== 25 && value !== 50
        && value !== 100 && value !== 200 && value !== 250 && value !== 500 && value !== 1000
        && value !== 2000 && value !== 2500 && value !== 5000) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid rounding increment");
    }
    const raw = `${value}`;
    if (scale === 0) return raw;
    const digits = int32(raw.byteCount);
    if (scale >= digits) return "0." + repeat("0", scale - digits) + raw;
    const at = raw.at16(uint32(digits - scale));
    if (at === null) throw new Error("ERR_INVALID_ARG_VALUE: Invalid increment scale");
    return raw.slice(raw.start, at) + "." + raw.slice(at, raw.end);
}

function defaultCompact(o: NumberFormatOptions): boolean {
    return (o.notation ?? "standard") === "compact" && o.minimumSignificantDigits === null
        && o.maximumSignificantDigits === null && o.minimumFractionDigits === null
        && o.maximumFractionDigits === null;
}

function precision(o: NumberFormatOptions, digits: Digits): string {
    const step = o.roundingIncrement ?? 1;
    if (step === 1) return defaultCompact(o) ? digits.width() : digits.skeleton();
    const scale = digits.minimumFractionDigits;
    if (scale === null || scale !== (digits.maximumFractionDigits ?? -1) || defaultCompact(o)) {
        throw new Error("ERR_INVALID_ARG_VALUE: A rounding increment requires fixed fraction digits");
    }
    return digits.width() + " precision-increment/" + increment(step, scale);
}

function digitSettings(o: NumberFormatOptions, currency: string | null): Digits {
    let lower: int32 = 0;
    let upper: int32 = 3;
    if (currency !== null && (o.notation ?? "standard") === "standard") {
        lower = nativeCurrencyDigits(intl(), currency);
        upper = lower;
    } else if ((o.style ?? "decimal") === "percent" || defaultCompact(o)) upper = 0;
    if ((o.roundingIncrement ?? 1) !== 1) upper = lower;
    const minimum = o.minimumFractionDigits;
    const maximum = o.maximumFractionDigits;
    if (maximum !== null && maximum < lower) lower = maximum;
    if (minimum !== null && minimum > upper) upper = minimum;
    return new Digits(o.minimumIntegerDigits, minimum ?? lower, maximum ?? upper,
        o.minimumSignificantDigits, o.maximumSignificantDigits);
}

function skeleton(o: NumberFormatOptions, digits: Digits, currency: string | null, unit: string | null): string {
    let spec = precision(o, digits) + unitSpec(o, currency, unit);
    if ((o.notation ?? "standard") === "compact") spec += (o.compactDisplay ?? "short") === "long" ? " compact-long" : " compact-short";
    if ((o.notation ?? "standard") === "scientific") spec += " scientific";
    if ((o.notation ?? "standard") === "engineering") spec += " engineering";
    const grouping = o.useGrouping;
    if (grouping !== null) spec += grouping ? " group-on-aligned" : " group-off";
    return spec + " sign-" + sign(o) + " rounding-mode-" + rounding(o.roundingMode ?? "halfExpand");
}

class Settings {
    readonly locale: string;
    readonly system: string;
    readonly style: string;
    readonly notation: string;
    readonly currency: string | null;
    readonly unit: string | null;
    readonly digits: Digits;
    readonly compact: boolean;
    readonly handle: NativeNumber;

    constructor(locales: Slice<string>, o: NumberFormatOptions) {
        validate(o);
        this.locale = selected(locales);
        this.system = nativeSystem(intl(), this.locale);
        this.style = o.style ?? "decimal";
        this.notation = o.notation ?? "standard";
        const currency = o.currency;
        const unit = o.unit;
        const code = currency === null ? null : currencyCode(currency);
        if (unit !== null) nativeUnitName(unit);
        this.currency = this.style === "currency" ? code : null;
        this.unit = this.style === "unit" ? unit : null;
        this.digits = digitSettings(o, this.currency);
        this.compact = defaultCompact(o);
        this.handle = nativeNumber(intl(), this.locale, skeleton(o, this.digits, this.currency, this.unit));
    }

    resolved(): NumberResolvedOptions {
        return new NumberResolvedOptions(this.locale, this.system, this.style, this.currency, this.unit,
            this.notation, this.digits.minimumIntegerDigits, this.digits.minimumFractionDigits,
            this.digits.maximumFractionDigits, this.compact ? 1 : this.digits.minimumSignificantDigits,
            this.compact ? 2 : this.digits.maximumSignificantDigits);
    }
}

function render(settings: Settings, value: float64): NativeParts {
    return nativeRender(settings.handle, value, settings.style === "unit");
}

function renderRange(settings: Settings, start: float64, end: float64): NativeParts {
    return nativeRange(settings.handle, start, end, settings.style === "unit");
}

export class NumberFormat {
    private readonly settings: Settings;

    constructor() {
        const tags = emptyLocales();
        this.settings = new Settings(tags, new NumberFormatOptions());
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.settings = new Settings(tags, new NumberFormatOptions());
    }

    constructor(locales: Slice<string>) {
        this.settings = new Settings(locales, new NumberFormatOptions());
    }

    constructor(locales: string, options: NumberFormatOptions) {
        const tags = oneLocale(locales);
        this.settings = new Settings(tags, options);
    }

    constructor(locales: Slice<string>, options: NumberFormatOptions) {
        this.settings = new Settings(locales, options);
    }

    format(value: float64): string {
        return nativeFormatNumber(this.settings.handle, value);
    }

    formatRange(start: float64, end: float64): string {
        return nativeFormatRange(this.settings.handle, start, end);
    }

    formatRangeToParts(start: float64, end: float64): IntlPart[] {
        return parts(renderRange(this.settings, start, end));
    }

    formatToParts(value: float64): IntlPart[] {
        return parts(render(this.settings, value));
    }

    resolvedOptions(): NumberResolvedOptions {
        return this.settings.resolved();
    }
}

declare function nativeDecimal(service: NativeIntl, locale: string, spec: string, value: string): NativeParts;


export function decimal(locale: string, spec: string, value: string): IntlPart[] {
    return parts(nativeDecimal(intl(), locale, spec, value));
}
