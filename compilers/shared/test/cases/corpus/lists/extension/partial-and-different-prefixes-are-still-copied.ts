export function run(n: int32): int32 {
    let a: int32[] = [1, 2, 3]; let b: int32[] = [8];
    a = [...a.slice(1), n]; b = [...a, 4]; a[0] = 9;
    return b[0] * 1000 + b[1] * 100 + b[2] * 10 + b[3];
}