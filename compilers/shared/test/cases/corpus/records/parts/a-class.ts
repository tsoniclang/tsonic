class Point { readonly x: int32; readonly y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
export function run(): int32 { const { y, x } = new Point(1, 2); return x * 10 + y; }