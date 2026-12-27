class K { n: int32; constructor() { this.n = 1; } @finish done(this: owned<K>): void {} }
function g(): int32 { throw new Error("a"); }
export function f(b: boolean): int32 { const k = new K(); if (b) { const x = g(); move(k).done(); return 1; } return 2; }