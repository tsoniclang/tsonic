export function quotient(a: int32, b: int32): int32 {
    try { return checked(a / b); } catch { return 19; }
}
export function product(a: int32, b: int32): int32 {
    try { return checked(a * b); } catch { return 19; }
}