class R { constructor() {} @finish end(this: owned<R>): void {} }
class P { constructor() {} @drop end(this: mut<P>): void {} }
class K { a: P; b: P; constructor() { this.a = new P(); this.b = new P(); } }
function make(): R { return new R(); }
function last(): void { throw new Error("x"); }
export function run(k: owned<K>, b: boolean): R { try { if (b) return make(); const p = move(k.b); k.b = move(p); return make(); } finally { last(); } }