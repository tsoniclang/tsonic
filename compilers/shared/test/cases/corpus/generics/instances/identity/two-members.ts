class K { n: int32; constructor(n: int32) { this.n = n; } }
class P { n: int32; constructor(n: int32) { this.n = n; } }
function f<T>(a: mut<T | K | P | null>): void { if (is<K | P>(a)) { a = new K(4); } }
export function run(): int32 { let a: int32 | K | P | null = new P(1); f<int32>(a); return is<K>(a) ? a.n : 0; }