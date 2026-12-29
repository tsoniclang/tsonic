import { divide, multiply } from "common:checked";
export function quotient(a: int32, b: int32): int32 {
    try { return divide(a, b); } catch { return 19; }
}
export function product(a: int32, b: int32): int32 {
    try { return multiply(a, b); } catch { return 19; }
}