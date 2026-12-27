export class Point implements ImplicitlyCopyable { readonly x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
export class Line implements ImplicitlyCopyable { readonly from: Point; constructor(from: Point) { this.from = from; } }
export class Maybe implements ImplicitlyCopyable { readonly from: Point | null; constructor(from: Point | null) { this.from = from; } }
export function lines(l: Line): Line[2] { return [l, l]; }
export function maybes(m: Maybe): Maybe[2] { return [m, m]; }
export function run(): int32[] {
    let a = lines(new Line(new Point(1, 2)));
    let first = a[0].from; first.y = 5;
    let b = maybes(new Maybe(new Point(1, 2)));
    if (b[0].from === null || b[1].from === null) return [];
    let other = b[0].from; other.y = 5;
    if (maybes(new Maybe(null))[1].from !== null) return [];
    return [first.y, a[1].from.y, other.y, b[1].from.y];
}