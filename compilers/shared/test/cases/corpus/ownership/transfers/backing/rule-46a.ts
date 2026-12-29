class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Tr { a: origins<View, a>; b: origins<View, b>; constructor(a: owned<View>, b: owned<View>) { this.a = move(a); this.b = move(b); } }
export function run(): string { let a = `a${1}`; let b = `b${2}`; let o = new Tr(new View(a), new View(b)); o.b = new View(o.a.n); let p = move(o); return `${p.a.n} ${p.b.n}`; }