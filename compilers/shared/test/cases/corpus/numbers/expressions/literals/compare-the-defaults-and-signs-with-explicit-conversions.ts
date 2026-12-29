export function run(n: int32): int32 {
    const one = 1;
    const two = 2e0;
    const arg = int8(n);
    const neg: int8 = -arg;
    const pos: int8 = +arg;
    if (!is<int32>(one) || !is<float64>(two)) return 0;
    return int32(neg) * 10 + int32(pos) + int32(int8(3.0)) + int32(int8(int16(7)));
}