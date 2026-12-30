function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
function combine(a: owned<int32>, b: int32): int32 {
    return a * 10 + b;
}
function observe(n: mut<int32>): int32 {
    return combine(n, bump(n));
}
export function run(): int32 {
    let n: int32 = 1;
    return observe(n);
}
