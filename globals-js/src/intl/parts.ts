// Owns IntlPart, getCanonicalLocales and supportedValuesOf.
import { oneLocale } from "./options";

declare function nativeGetCanonicalLocales(locales: Slice<string>): string[];
declare function nativeSupportedValuesOf(key: string): string[];

export type NativeIntlPart = {
    type: string,
    value: string,
    unit: string | null,
    source: string | null
};

export class IntlPart {
    readonly type: string;
    readonly value: string;
    readonly unit: string | null;
    readonly source: string | null;

    constructor(type: string, value: string, unit: string | null, source: string | null) {
        this.type = type;
        this.value = value;
        this.unit = unit;
        this.source = source;
    }
}

export function supportedValuesOf(key: string): string[] {
    if (key !== "calendar" && key !== "collation" && key !== "currency"
        && key !== "numberingSystem" && key !== "timeZone" && key !== "unit") {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid supportedValuesOf key");
    }
    return nativeSupportedValuesOf(key);
}

export function getCanonicalLocales(locales: string): string[] {
    const tags = oneLocale(locales);
    return nativeGetCanonicalLocales(tags);
}

export function getCanonicalLocales(locales: Slice<string>): string[] {
    return nativeGetCanonicalLocales(locales);
}

export function partsFromNative(records: Slice<NativeIntlPart>): IntlPart[] {
    let result: IntlPart[] = [];
    for (const record of records) {
        result.add(new IntlPart(record.type, record.value, record.unit, record.source));
    }
    return move(result);
}
