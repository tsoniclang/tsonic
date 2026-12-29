class Editor { n: mut<string, n>; constructor(n: mut<string>) { this.n = n; } }
class Outer { e: origins<Editor, e>; k: string; constructor(e: owned<Editor>, k: string) { this.e = move(e); this.k = k; } }
class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Seen { v: origins<View, v>; k: string; constructor(v: owned<View>, k: string) { this.v = move(v); this.k = k; } }
class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
class Lists { e: origins<Many, e>; k: string[]; constructor(e: owned<Many>, k: owned<string[]>) { this.e = move(e); this.k = move(k); } }
class Hold { o: origins<Outer, o>; z: int32; constructor(o: owned<Outer>) { this.o = move(o); this.z = 1; } }

export function run(): string { let first = `first ${1}`; let o = new Outer(new Editor(first), `own ${5}`); o.e = new Editor(o.k); let p = move(o); p.e.n = `written ${7}`; return `${p.k} ${first}`; }