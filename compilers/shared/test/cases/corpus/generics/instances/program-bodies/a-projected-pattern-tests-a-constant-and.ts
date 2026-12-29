function next(n: mut<int32>): int32 { n += 1; return n; }
function matches<T>(n: mut<int32>): boolean { return is<T>(next(n)); }
function literal<T>(): boolean { return is<T>(1); }
export function run(): int32 {
    let n: int32 = 0;
    if (!matches<int32>(n) || matches<boolean>(n)) return -1;
    if (literal<boolean>() || !literal<int32>()) return -2;
    return n;
}