function swap<A, B>(a: A, b: B, n: int32): int32 {
    if (n === 0) return is<int32>(a) ? 1 : 2;
    return swap(b, a, n - 1);
}
export function run(n: int32): int32 { return swap(7, "b", n); }