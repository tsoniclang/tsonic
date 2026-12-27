class A { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): void { let p = { a: new A(1), n: 2 }; const a = move(p.a); const q = { ...p, a: new A(3) }; p.a = move(a); }