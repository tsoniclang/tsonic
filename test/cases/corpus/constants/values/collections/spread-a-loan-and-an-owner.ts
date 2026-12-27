function compute(): int32 {
    let a: int32[] = [1];
    const b: int32[] = [2, 3];
    const c = [...a, ...move(b)];
    a[0] = 9;
    return c[0] * 1000 + c[1] * 100 + c[2] * 10 + a[0];
}
const result = compute();
export function run(): int32 { return result; }