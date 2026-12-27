function twice(n: int32): int32 { return n + n; }
function offset(n: int32): int32 {
    const base = 10;
    return comptime(twice(base)) + n;
}
const first = offset(1);
export function run(n: int32): int32 { return first + offset(n); }