class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void {} }
function f<T extends int32 | float64>(x: T, y: T): int32 { const t = new Tx(); let n = 0; try { const r = x / y; n = 1; } catch (e) { n = 2; } move(t).end(); return n; }
export function run(): int32[] { return [f(int32(1), 0), f(1.0, 0.0), f(int32(1), 1)]; }