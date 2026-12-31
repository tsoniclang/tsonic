function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
function combine(a: owned<int32>, b: int32): int32 {
    return a * 10 + b;
}
export function run(): int32 {
    let xs: int32[2] = [1, 2];
    return combine(xs[0], bump(xs[0]));
}
