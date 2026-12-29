import { power } from "common:checked";
export function run(base: int32, n: uint32): int32 {
    try { return power(base, n); }
    catch { return 17; }
}