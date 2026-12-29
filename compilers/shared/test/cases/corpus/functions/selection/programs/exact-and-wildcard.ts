class Pair<A, B> {}
class Box<T> {}
function classify(n: int32 | float64): boolean { return is<int32>(n); }
export function integer(): boolean { return classify(int32(1)); }
export function real(): boolean { return classify(float64(1)); }
function project<T>(value: T | int32): int32 {
    if (is<T>(value)) return 0;
    return value;
}
export function disjoint(): int32 { return project<string>(42); }
export function root(): int32 { return project<boolean | string>(true); }
export function overlap(): int32 { return project<int32 | string>(42); }
function pair(value: Pair<int32, string> | Pair<int32, boolean> | Pair<int64, boolean>): int32 {
    let result: int32 = 0;
    if (is<Pair<int32, string>>(value)) result += 10;
    if (is<Pair<int32, _>>(value)) result += 1;
    return result;
}
export function both(): int32 { return pair(new Pair<int32, string>()); }
export function partial(): int32 { return pair(new Pair<int32, boolean>()); }
export function neither(): int32 { return pair(new Pair<int64, boolean>()); }
function box(value: Box<int32> | Box<int32 | string>): int32 {
    if (!is<Box<_>>(value)) return -1;
    if (is<Box<int32>>(value)) return 1;
    return 2;
}
export function simple(): int32 { return box(new Box<int32>()); }
export function nested(): int32 { return box(new Box<int32 | string>()); }
function increment(n: mut<int32>): int32 { n += 1; return n; }
export function known(): int32 {
    let count: int32 = 0;
    if (is<int32>(increment(count))) return count;
    return -1;
}