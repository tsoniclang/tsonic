declare function nativeParseInteger(text: string): int64 | null;
declare function nativeParseRadix(text: string, radix: int32): int64 | null;
declare function nativeParseFloat(text: string): float64 | null;
declare function nativeIsFinite(value: float64): boolean;
declare function nativeIsNaN(value: float64): boolean;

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
