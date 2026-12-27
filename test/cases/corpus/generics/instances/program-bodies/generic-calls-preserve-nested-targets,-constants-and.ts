function add<T>(n: int32): int32 { return n + 1; }
function count<T>(n: int32): int32 {
    if (n === 0) return 10;
    return add<T>(count<T>(n - 1));
}
export function run(n: int32): int32 {
    return count<boolean>(n) + count<int32>(2) + count<boolean>(0);
}