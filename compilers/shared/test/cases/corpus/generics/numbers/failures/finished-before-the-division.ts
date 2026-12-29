class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void {} }
function f<T extends int32 | float64>(x: T, y: T): T { const t = new Tx(); move(t).end(); return x / y; }
export function run(): float64[] { return [f(3.0, 2.0), float64(f(int32(7), 2))]; }