// Owns IntlPart, getCanonicalLocales and supportedValuesOf.
import { NativeIntl, intl } from "./icu";
import { oneLocale } from "./options";

declare function nativeGetCanonicalLocales(service: NativeIntl, locales: Slice<string>): string[];
declare function nativeSupportedValuesOf(service: NativeIntl, key: string): string[];

declare function nativeSelected(service: NativeIntl, locales: Slice<string>): string;

export function selected(locales: Slice<string>): string {
    return nativeSelected(intl(), locales);
}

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
    let values = nativeSupportedValuesOf(intl(), key);
    for (let i: uint32 = 1; i < values.count; i += 1) {
        let at = i;
        const value = values[i];
        while (at > 0 && values[at - 1].compare(value) > 0) {
            values[at] = values[at - 1];
            at -= 1;
        }
        values[at] = value;
    }
    return move(values);
}

export function getCanonicalLocales(locales: string): string[] {
    const tags = oneLocale(locales);
    return nativeGetCanonicalLocales(intl(), tags);
}

export function getCanonicalLocales(locales: Slice<string>): string[] {
    return nativeGetCanonicalLocales(intl(), locales);
}
