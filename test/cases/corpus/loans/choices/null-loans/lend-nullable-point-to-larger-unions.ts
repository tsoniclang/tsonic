class Point { n: int32; constructor(n: int32) { this.n = n; } }
type Getter = () => int32;
function small(x: Point | int32 | null): int32 { return x === null ? 1 : is<Point>(x) ? x.n : x; }
function wide(x: Point | Getter | null): int32 { return x === null ? 2 : is<Point>(x) ? x.n : x(); }
function forward(x: Point | null): int32 { return small(x) * 10 + wide(x); }
export function run(yes: boolean): int32 { return yes ? forward(new Point(7)) : forward(null); }