class V { x: borrow<int32>; constructor(x: int32) { this.x = x; } }
export function run(x: mut<int32>): V | null { while (true) { try { return new V(x); } finally { x += 1; break; } } return null; }