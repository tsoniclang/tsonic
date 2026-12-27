class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void {} }
function f<T extends int32 | float64>(x: T, y: T): T { const t = new Tx(); const r = x / y; move(t).end(); return r; }
export function run(): float64 { return f(3.0, 2.0); }