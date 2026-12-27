class Box { readonly n: int32; constructor(n: int32) { this.n = n; } }
function pick(p: Box): borrow<Box> { const [q, r] = [p, 1]; return q; }
export function run(): int32 { const p = new Box(6); return pick(p).n; }