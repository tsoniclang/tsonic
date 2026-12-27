class View { n: borrow<string, n>; constructor(n: string) { this.n = n; }  }
export function run(): void { let a = `a${1}`; let b = `b${2}`; const w = new View(a); const s = w.n; a = "new"; }