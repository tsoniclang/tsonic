class K { n: int32; constructor() { this.n = 1; } @finish done(this: owned<K>): void {} area(): int32 { throw new Error("x"); } }
export function f(t: owned<K>): int32 { return t.area(); }