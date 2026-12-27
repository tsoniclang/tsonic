class K { n: int32; constructor(n: int32) { this.n = n; } }
class P { constructor() {} }
function f<T extends Copyable>(a: mut<T | K | null>): void { if (is<K>(a)) return; a = new P(); }