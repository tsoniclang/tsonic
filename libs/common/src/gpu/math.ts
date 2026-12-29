// The selected NVIDIA implementation. Preserve both signs of zero.
export function tanhSingle(x: float32, expm1: (value: float32) => float32): float32 {
    if (x === 0) {
        return x;
    }
    const magnitude = x < 0 ? -x : x;
    const m = expm1(-2 * magnitude);
    return (x < 0 ? m : -m) / (2 + m);
}
