export function run(base: int32, n: uint32): int32 {
    try { return checked(base ** n); }
    catch { return 17; }
}