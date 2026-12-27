class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
@reference class Box { v: View; constructor(v: owned<View>) { this.v = move(v); } }
export function run(): void { let a = `a${1}`; let b = `b${2}`; const box = new Box(new View(a)); }