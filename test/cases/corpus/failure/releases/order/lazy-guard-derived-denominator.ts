export function f(kind: int32, allow: boolean, d: int32): int32 {
    const room: int32 = 96;
    const denom: int32 = d - 6;
    const out: int32 =
        kind === 2
            ? (denom === 0 || !allow ? 9 : room / denom)
            : (kind === 1
                ? (allow && denom !== 0 ? room / denom : 10)
                : (allow ? (denom !== 0 ? room / denom : 11) : 12));
    return out;
}