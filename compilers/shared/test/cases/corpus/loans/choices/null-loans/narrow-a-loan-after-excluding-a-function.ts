class Point { n: int32; constructor(n: int32) { this.n = n; } }
type Getter = () => int32;
function small(x: Point | int32 | null): int32 { return x === null ? 1 : is<Point>(x) ? x.n : x; }
function one(x: Point | null): int32 { return x === null ? 2 : x.n; }
function some(x: Point | Getter | int32 | null): int32 {
    if (is<Getter>(x)) return x();
    const value = small(x);
    return is<int32>(x) ? value : value * 10 + one(x);
}
function widen(x: Point | int32 | null): int32 { return some(x); }
function seven(): int32 { return 7; }
export function run(): int32 { return widen(null) + widen(new Point(4)) + widen(5) + some(seven); }