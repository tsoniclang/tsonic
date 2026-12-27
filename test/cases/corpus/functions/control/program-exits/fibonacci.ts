function fib(n: int32): int32 {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}

export function run(n: int32): int32 { return fib(n); }