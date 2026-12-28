// Owns NumberFormat, its options and resolved options over the platform Intl.NumberFormat.
import { IntlPart, partsFromNative } from "./parts";
import type { NativeIntlPart } from "./parts";
import { emptyLocales, oneLocale } from "./options";

declare class NativeNumberFormat implements ImplicitlyCopyable {
}

type NativeNumberFormatOptions = {
    localeMatcher: string | null,
    style: string | null,
    currency: string | null,
    currencyDisplay: string | null,
    currencySign: string | null,
    unit: string | null,
    unitDisplay: string | null,
    notation: string | null,
    compactDisplay: string | null,
    signDisplay: string | null,
    useGrouping: boolean | null,
    minimumIntegerDigits: int32 | null,
    minimumFractionDigits: int32 | null,
    maximumFractionDigits: int32 | null,
    minimumSignificantDigits: int32 | null,
    maximumSignificantDigits: int32 | null,
    roundingMode: string | null,
    roundingIncrement: int32 | null
};

type NativeNumberResolved = {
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
};

declare function nativeCreateNumberFormat(
    locales: Slice<string>,
    options: NativeNumberFormatOptions
): NativeNumberFormat;
declare function nativeNumberFormatFormat(formatter: NativeNumberFormat, value: float64): string;
declare function nativeNumberFormatFormatToParts(
    formatter: NativeNumberFormat,
    value: float64
): NativeIntlPart[];
declare function nativeNumberFormatFormatRange(
    formatter: NativeNumberFormat,
    start: float64,
    end: float64
): string;
declare function nativeNumberFormatFormatRangeToParts(
    formatter: NativeNumberFormat,
    start: float64,
    end: float64
): NativeIntlPart[];
declare function nativeNumberFormatResolvedOptions(
    formatter: NativeNumberFormat
): NativeNumberResolved;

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

function validateNumberFormatOptions(options: NumberFormatOptions): void {
    const localeMatcher = options.localeMatcher;
    if (localeMatcher !== null && localeMatcher !== "lookup" && localeMatcher !== "best fit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format localeMatcher");
    }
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
    const roundingMode = options.roundingMode;
    if (roundingMode !== null && roundingMode !== "ceil" && roundingMode !== "floor"
        && roundingMode !== "expand" && roundingMode !== "trunc"
        && roundingMode !== "halfCeil" && roundingMode !== "halfFloor"
        && roundingMode !== "halfExpand" && roundingMode !== "halfTrunc"
        && roundingMode !== "halfEven") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid number format roundingMode");
    }
}

function numberFormatOptionsOf(
    options: NumberFormatOptions | null
): NativeNumberFormatOptions {
    if (options === null) {
        return {
            localeMatcher: null,
            style: null,
            currency: null,
            currencyDisplay: null,
            currencySign: null,
            unit: null,
            unitDisplay: null,
            notation: null,
            compactDisplay: null,
            signDisplay: null,
            useGrouping: null,
            minimumIntegerDigits: null,
            minimumFractionDigits: null,
            maximumFractionDigits: null,
            minimumSignificantDigits: null,
            maximumSignificantDigits: null,
            roundingMode: null,
            roundingIncrement: null
        };
    }
    validateNumberFormatOptions(options);
    return {
        localeMatcher: options.localeMatcher,
        style: options.style,
        currency: options.currency,
        currencyDisplay: options.currencyDisplay,
        currencySign: options.currencySign,
        unit: options.unit,
        unitDisplay: options.unitDisplay,
        notation: options.notation,
        compactDisplay: options.compactDisplay,
        signDisplay: options.signDisplay,
        useGrouping: options.useGrouping,
        minimumIntegerDigits: options.minimumIntegerDigits,
        minimumFractionDigits: options.minimumFractionDigits,
        maximumFractionDigits: options.maximumFractionDigits,
        minimumSignificantDigits: options.minimumSignificantDigits,
        maximumSignificantDigits: options.maximumSignificantDigits,
        roundingMode: options.roundingMode,
        roundingIncrement: options.roundingIncrement
    };
}

export class NumberFormat {
    private readonly handle: NativeNumberFormat;

    constructor() {
        const tags = emptyLocales();
        this.handle = nativeCreateNumberFormat(tags, numberFormatOptionsOf(null));
    }

    constructor(locales: string) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateNumberFormat(tags, numberFormatOptionsOf(null));
    }

    constructor(locales: Slice<string>) {
        this.handle = nativeCreateNumberFormat(locales, numberFormatOptionsOf(null));
    }

    constructor(locales: string, options: NumberFormatOptions) {
        const tags = oneLocale(locales);
        this.handle = nativeCreateNumberFormat(tags, numberFormatOptionsOf(options));
    }

    constructor(locales: Slice<string>, options: NumberFormatOptions) {
        this.handle = nativeCreateNumberFormat(locales, numberFormatOptionsOf(options));
    }

    format(value: float64): string {
        return nativeNumberFormatFormat(this.handle, value);
    }

    formatRange(start: float64, end: float64): string {
        return nativeNumberFormatFormatRange(this.handle, start, end);
    }

    formatRangeToParts(start: float64, end: float64): IntlPart[] {
        return partsFromNative(nativeNumberFormatFormatRangeToParts(this.handle, start, end));
    }

    formatToParts(value: float64): IntlPart[] {
        return partsFromNative(nativeNumberFormatFormatToParts(this.handle, value));
    }

    resolvedOptions(): NumberResolvedOptions {
        const record = nativeNumberFormatResolvedOptions(this.handle);
        return new NumberResolvedOptions(
            record.locale,
            record.numberingSystem,
            record.style,
            record.currency,
            record.unit,
            record.notation,
            record.minimumIntegerDigits,
            record.minimumFractionDigits,
            record.maximumFractionDigits,
            record.minimumSignificantDigits,
            record.maximumSignificantDigits
        );
    }
}
