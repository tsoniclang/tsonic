class View implements Clone { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
function take(s: owned<string>): void {}
export function run(): string { let a = `a${1}`; let b = `b${2}`; let alias = new View(a); const w = alias.clone(); alias = new View(b); take(move(a)); return w.n; }