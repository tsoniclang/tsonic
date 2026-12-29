function helper(x: int32): int32 {
    let n: int32 = x;
    while (n > 0) {
        const k = (v: mut<int32>): int32 => {
            while (v > 0) {
                v = v - 1;
                continue;
            }
            return v;
        };
        return k(n);
    }
    return n;
}
export function run(x: int32): int32 {
    return helper(x);
}