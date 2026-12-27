function f(n: int32): int32 {
    try {
        if (n < 0) throw new Error("negative");
        return n + 1;
    } catch (e) {
        return 0;
    }
}
export function run(n: int32): int32 { return f(n); }