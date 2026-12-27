export class Point implements ImplicitlyCopyable { readonly x: int32; readonly y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
export class Two { readonly first: Point; readonly second: Point; constructor(first: Point, second: Point) { this.first = first; this.second = second; } }
export function twice(p: Point): Two { return new Two(p, p); }
export function sum(t: Two): int32 { return t.first.x * 1000 + t.first.y * 100 + t.second.x * 10 + t.second.y; }
export function run(): int32 { return sum(twice(new Point(1, 2))); }