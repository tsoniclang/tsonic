class V { n: borrow<string, n>; constructor(n: string, other: string) { this.n = other; } }
export function run(): void { let a = `a${1}`; let b = `b${2}`; const w = new V(a, b); }