class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
export function f(b: boolean, c: owned<Tx>): Tx | null {
  while (true) { try { return move(c); } finally { if (b) throw new Error("x"); } }
  return null;
}