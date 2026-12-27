function take<T extends Sendable & Copyable>(x: owned<T>): void {}
function two<T extends int32 | float64>(x: T): T { const q = x; take(q); const r = q; take(r); return q + r + x; }
export function run(): float64[] { return [two(1.5), float64(two(int32(2)))]; }