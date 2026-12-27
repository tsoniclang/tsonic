class C { n: int32; constructor() { this.n = 1; } }
function part(c: mut<C>, x: int32): mut<int32> { return c.n; }
export function run(): int32 { let c = new C(); { let n: mut<int32> = part(c, c.n + 1); n = 9; } return c.n; }