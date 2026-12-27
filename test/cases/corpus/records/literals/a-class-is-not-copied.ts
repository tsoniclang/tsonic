class C { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): void { const p = { c: new C(1) }; const q = p; }