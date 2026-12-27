class Box { n: int32; constructor(n: int32) { this.n = n; } }
class View { readonly box: borrow<Box, box>; constructor(box: Box) { this.box = box; } }
export function run(): int32 { const b = new Box(4); const f = (x: Box): View => new View(x); return f(b).box.n; }