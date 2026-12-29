class View { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
export function run(): int32 { let a = 1; const all = [new View(a)]; a = 2; return all[0].n; }