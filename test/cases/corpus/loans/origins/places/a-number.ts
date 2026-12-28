class L { n: int32; f: (() => int32)[]; constructor() { this.n = 1; this.f = []; } all(this: mut<L>): mut<(() => int32)[]> { return this.f; } }
function count(h: mut<L>): mut<int32> { return h.n; }
function set(n: mut<int32>, to: int32): void { n = to; }
export function run(a: int32): int32 { let h = new L(); h.all().push(() => 7); set(count(h), a); return h.n + h.f[0](); }