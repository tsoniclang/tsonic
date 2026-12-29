class Out { n: int32; constructor() { this.n = 0; } }
class Res { out: mut<Out, out>; constructor(out: mut<Out>) { this.out = out; } @drop end(this: mut<Res>): void { this.out.n += 1; } }
function f<T>(x: T, out: mut<Out>): int32 { try { const r = new Res(out); if (has<{ v: int32 }>(x)) return x.v; } catch (e) { return 8; } return 9; }
export function run(): int32 { let out = new Out(); const r = f(1, out) * 10 + f({ v: 1 }, out); return r * 10 + out.n; }