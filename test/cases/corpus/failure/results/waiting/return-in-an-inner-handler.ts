class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void {} }
function fails(): void { throw new Error("a"); }
function note(): void {}
export function run(): void { const t = new Tx(1); try { try { fails(); } catch { return; } } finally { note(); } move(t).commit(); }