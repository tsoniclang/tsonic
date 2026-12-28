// Owns the shared Intl canonicalization and supported-values natives.
import { sliceValues } from "./options.mjs";

export function nativeGetCanonicalLocales(locales) {
    return Intl.getCanonicalLocales(sliceValues(locales));
}

export function nativeSupportedValuesOf(key) {
    return Array.from(Intl.supportedValuesOf(key)).sort();
}
