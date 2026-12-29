class Editor { n: mut<string, n>; constructor(n: mut<string>) { this.n = n; } }
class Outer { e: origins<Editor, e>; k: string; constructor(e: owned<Editor>, k: string) { this.e = move(e); this.k = k; } }
class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Seen { v: origins<View, v>; k: string; constructor(v: owned<View>, k: string) { this.v = move(v); this.k = k; } }
class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
class Lists { e: origins<Many, e>; k: string[]; constructor(e: owned<Many>, k: owned<string[]>) { this.e = move(e); this.k = move(k); } }
class Hold { o: origins<Outer, o>; z: int32; constructor(o: owned<Outer>) { this.o = move(o); this.z = 1; } }
class Two { a: origins<Many, a>; b: origins<Many, b>; constructor(a: owned<Many>, b: owned<Many>) { this.a = move(a); this.b = move(b); } }
function bad(p: owned<Two>): string { let out = ``; for (const x of p.a.n) { p.b.n.clear(); out = `${out}${x}`; } return out; }
export function run(): string { let base: string[] = [`b${1}`, `b${2}`]; let other: string[] = []; let o = new Two(new Many(base), new Many(other)); o.b = new Many(o.a.n); return bad(move(o)); }