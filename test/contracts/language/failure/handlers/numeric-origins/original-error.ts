import { add as checkedAdd } from "common:checked";
// An astral character before every span 🛰
export function divide(n: int32): int32 { return 3 / n; }
export function remainder(n: int32): int32 { return 4 % n; }
export function rethrow(n: int32): int32 {
    try { return divide(n); } catch (error) { throw move(error); }
}
export function add(n: int32): int32 { return checkedAdd(n, 1); }
export function shift(n: uint32): int32 { return 1 << n; }
export function narrow(n: float64): int32 { return int32(n); }
export function at(n: uint32): int32 {
    const a = new int32[2]();
    return a[n];
}
export async function later(n: owned<int32>): Task<int32> { return divide(n); }