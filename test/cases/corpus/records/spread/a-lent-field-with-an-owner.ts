class A { n: int32; constructor(n: int32) { this.n = n; } }
export function run(p: { a: A, n: int32 }): void { const q = { ...p, n: 2 }; }