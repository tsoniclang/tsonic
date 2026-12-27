class B { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { let r: B | null = null; const b = new B(3); r ??= move(b); return r.n; }