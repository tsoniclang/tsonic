class Box { n: int32; constructor(n: int32) { this.n = n; } }
class View { readonly box: borrow<Box, box>; constructor(box: Box) { this.box = box; } }
export function run(): int32 { const f = (x: Box) => new View(x); return 1; }