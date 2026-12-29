class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void {} }
function f<T extends int32 | uint8>(x: T): int64 { const t = new Tx(); const r = int64(x); move(t).end(); return r; }
export function run(): int32 { return int32(f(int32(-4))); }