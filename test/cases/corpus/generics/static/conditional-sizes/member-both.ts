const w: uint32 = 3;
class Box<N extends comptime<uint32>> { static readonly width: uint32 = N === 0 ? N + 1 : N - 1; row: int32[Box.width]; constructor() { this.row = new int32[Box.width](); } }
export function run(): uint32 { const x = new Box<w>(); return x.row.slice(0).count; }