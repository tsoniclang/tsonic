import { nativeParseInteger, nativeParseRadix, nativeParseFloat, nativeIsFinite, nativeIsNaN } from "platform:number";
export function parseInt(text: string): int64 | null {
    return nativeParseInteger(text);
}

export function parseInt(text: string, radix: int32): int64 | null {
    return nativeParseRadix(text, radix);
}

export function parseFloat(text: string): float64 | null {
    return nativeParseFloat(text);
}

export function isFinite(value: float64): boolean {
    return nativeIsFinite(value);
}

export function isNaN(value: float64): boolean {
    return nativeIsNaN(value);
}
