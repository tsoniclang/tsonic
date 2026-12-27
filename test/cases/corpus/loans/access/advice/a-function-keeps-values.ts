export function makeRule(rate: int32, low: int32): (n: int32) => int32 {
    return move((n: int32): int32 => n * rate + low);
}