class K { n: int32; constructor() { this.n = 1; } @finish done(this: owned<K>): void {} }
export function f(b: boolean): int32 { const k = new K(); if (b) throw new Error("a"); return 2; }