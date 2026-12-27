function f<T extends int8 | float64>(x: T): float64 {
    return float64(int8(x)) + float64(int16(x)) + float64(int32(x)) + float64(int64(x)) + float64(uint8(x)) + float64(uint16(x)) + float64(uint32(x)) + float64(uint64(x))
        + float64(float32(x)) + float64(x);
}
export function run(): float64[] { return [f(int8(3)), f(2.0)]; }