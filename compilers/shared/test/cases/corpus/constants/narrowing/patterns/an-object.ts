class P { x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
const { x, y } = new P(1, 2); export function run(): int32 { return x * 10 + y; }