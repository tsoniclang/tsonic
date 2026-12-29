class K { n: int32; constructor() { this.n = 1; } }
class L { all: int32[]; constructor() { this.all = []; } grow(this: mut<L>, k: K, a: int32): borrow<K, k> { this.all.push(a); return k; } }
function first(l: L): borrow<int32[], l> { return l.all; }
function see(l: int32[], k: K): void {}
export function run(l: mut<L>, k: K, a: int32): void { see(first(l), l.grow(k, a + 1)); }