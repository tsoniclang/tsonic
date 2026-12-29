class Editor { n: mut<string, n>; constructor(n: mut<string>) { this.n = n; } }
class Outer { e: origins<Editor, e>; k: string; constructor(e: owned<Editor>, k: string) { this.e = move(e); this.k = k; } }
class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Seen { v: origins<View, v>; k: string; constructor(v: owned<View>, k: string) { this.v = move(v); this.k = k; } }
class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
class Lists { e: origins<Many, e>; k: string[]; constructor(e: owned<Many>, k: owned<string[]>) { this.e = move(e); this.k = move(k); } }
class Hold { o: origins<Outer, o>; z: int32; constructor(o: owned<Outer>) { this.o = move(o); this.z = 1; } }
class Tr { a: origins<View, a>; b: origins<View, b>; constructor(a: owned<View>, b: owned<View>) { this.a = move(a); this.b = move(b); } }
export function run(): string { let first = `f ${1}`; let two = `t ${1}`; let o = new Tr(new View(first), new View(two)); o.b = new View(o.a.n); let p = move(o); return `${p.a.n} ${p.b.n}`; }