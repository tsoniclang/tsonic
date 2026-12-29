async function step(): Task<int32> { return 1; }
class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class P { n: int32; constructor(n: int32) { this.n = n; } }
function use<T>(p: owned<T>, k: int32): T { return move(p); }
export async function run(): Task<void> { let a = `a${1}`; let b = `b${2}`; use(new View(a), await step()); }