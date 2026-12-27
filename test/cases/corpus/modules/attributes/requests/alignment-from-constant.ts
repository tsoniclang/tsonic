const alignment: uint32 = 4 * 2;
attr(align(alignment));
class Point { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 { return new Point(3).x; }