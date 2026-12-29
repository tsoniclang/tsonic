class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Tr { a: origins<View, a>; b: origins<View, b>; constructor(a: owned<View>, b: owned<View>) { this.a = move(a); this.b = move(b); } }
function show(p: owned<Tr>): string { return `${p.a.n} ${p.b.n}`; }
export function run(): string { let a = `a${1}`; let b = `b${2}`; let o = new Tr(new View(a), new View(a)); return show(move(o)); }