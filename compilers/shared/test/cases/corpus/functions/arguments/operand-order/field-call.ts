function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
function combine(a: owned<int32>, b: int32): int32 {
    return a * 10 + b;
}
export function run(): int32 {
    let obj: { n: int32 } = { n: 1 };
    return combine(obj.n, bump(obj.n));
}
