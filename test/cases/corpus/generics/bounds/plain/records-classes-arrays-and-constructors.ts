type Pair<T extends Plain> = { left: T, right: T };
class Point implements Plain, ImplicitlyCopyable {
    x: int32;
    constructor(x: int32) { this.x = x; }
}
function pair<F extends typefn<[Plain]>>(v: F<Point>): int32 { return 1; }
function value<T extends Plain>(v: T): int32 { return 2; }
function numeric<T extends int32 | uint32>(v: T): int32 { return value(v); }
function clone<T extends Plain & Copyable>(v: T): T { return copy(v); }
export function run(): int32 {
    const p = new Point(3);
    const both: Pair<Point> = { left: p, right: clone(p) };
    const items: int32[2] = [4, 5];
    return pair<Pair>(both) + value(both) + value(items) + numeric(p.x);
}