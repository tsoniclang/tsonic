class Box { r: borrow<int32>; constructor(r: int32) { this.r = r; } }
export function run(b: boolean, out: mut<Box>): void { const x: int32 = 1; const y: int32 = 2; out = new Box(b ? x : y); }