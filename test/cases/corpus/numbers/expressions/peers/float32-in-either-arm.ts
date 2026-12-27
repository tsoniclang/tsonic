export function run(c: boolean): int32 {
    const x: float32 = 8;
    const a = c ? (1 + 2) : x;
    const b = c ? x : (+4);
    return int32(a * 10 + b);
}