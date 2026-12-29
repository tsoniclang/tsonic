interface Shape { area(): int32; }
class Rectangle implements Shape { w: int32; h: int32; constructor(side: int32) { this.w = side; this.h = side; } constructor(w: int32, h: int32) { this.w = w; this.h = h; } area(): int32 { return this.w * this.h; } }
function size(s: Shape): int32 { return s.area(); }
export function run(): int32 { return size(new Rectangle(3)) * 10 + size(new Rectangle(2, 3)); }