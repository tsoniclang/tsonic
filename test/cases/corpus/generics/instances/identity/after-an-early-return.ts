class K { n: int32; constructor(n: int32) { this.n = n; } }
function f<T extends Copyable>(a: mut<T | K | null>): void { if (is<K>(a)) return; a = new K(4); }
export function run(): int32 { let a: int32 | K | null = null; f<int32>(a); return is<K>(a) ? a.n : 0; }