class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
function f(x: int32 | null): int32 { const t = new Tx(); move(t).end(); if (x === null ? true : x !== null) return 1; return 2; }
export function run(): int32 { return f(null) * 10 + f(3); }