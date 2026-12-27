export class Point implements ImplicitlyCopyable { readonly x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
function raise(p: mut<Point>): void { p.y += 1; }
export function raised(p: Point): int32 { let q = p; raise(q); return p.y * 10 + q.y; }
export function run(): int32[] {
    const p = new Point(1, 2);
    const n = raised(p);
    return [n, p.y];
}