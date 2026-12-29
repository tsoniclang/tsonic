class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Seen { v: origins<View, v>; k: string; constructor(v: owned<View>, k: string) { this.v = move(v); this.k = k; } }
export function run(): string { let a = `a${1}`; let b = `b${2}`; let o = new Seen(new View(a), `k${3}`); o.v = new View(o.k); return o.v.n; }