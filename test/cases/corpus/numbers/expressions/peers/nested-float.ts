export function run(c: boolean, d: boolean): float32 {
    const x: float32 = 2.5;
    const n = c ? -1 : d ? 1 : x;
    return n;
}