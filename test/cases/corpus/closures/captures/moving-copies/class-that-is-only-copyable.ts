class C implements Copyable { x: int32; constructor() { this.x = 1; } }
function see(c: C): int32 { return c.x; }
export function f(): int32 { let c = new C(); const g = move(() => see(c)); return see(c); }