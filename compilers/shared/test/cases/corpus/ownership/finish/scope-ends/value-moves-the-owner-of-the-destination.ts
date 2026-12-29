class S { n: int32; constructor(n: int32) { this.n = n; } }
class P { s: S; constructor() { this.s = new S(1); } }
function take(s: owned<S>): int32 { return s.n; }
export function run(): void { let p = new P(); p.s.n = take(move(p.s)); }