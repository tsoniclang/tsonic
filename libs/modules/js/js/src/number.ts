import { parseFloat as decimal, parseInt as integer, isFinite as finite, isNaN as nan } from "common:numbers/prefix";

export function parseFloat(text: string): float64 | null {
    return decimal(text);
}
export function parseInt(text: string): int64 | null {
    return integer(text);
}
export function parseInt(text: string, radix: int32): int64 | null {
    return integer(text, radix);
}
export function isNaN(value: float64): boolean {
    return nan(value);
}
export function isFinite(value: float64): boolean {
    return finite(value);
}
