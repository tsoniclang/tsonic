class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
class Two { a: origins<Many, a>; b: origins<Many, b>; constructor(a: owned<Many>, b: owned<Many>) { this.a = move(a); this.b = move(b); } }
function bad(p: owned<Two>): string { let out = ``; for (const x of p.a.n) { p.b.n.clear(); out = `${out}${x}`; } return out; }
export function run(): string { let base: string[] = [`b${1}`, `b${2}`]; let other: string[] = []; let o = new Two(new Many(base), new Many(other)); o.b = new Many(o.a.n); return bad(move(o)); }