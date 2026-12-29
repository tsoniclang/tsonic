class P<K, V = K> { n: int32; constructor() { this.n = 1; } }
function f(x: P): int32 { return 1; }
function g(x: P<int32, int32, int32>): int32 { return 1; }
interface I<T = int32> { get(): T; }
class Q implements I<int32, int32> { constructor() {} get(): int32 { return 1; } }
export function run(): void { const p = new P(); const q = new P<int32, int32, int32>(); }