class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
export function f(b: boolean, c: owned<Tx>): Tx | null {
  try { return move(c); } finally { let k = 1; }
}