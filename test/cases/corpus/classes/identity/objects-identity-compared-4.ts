@reference class A { n: int32; constructor(n: int32) { this.n = n; } }
function look(x: mut<A>, y: A): boolean { return x === y; }
export function f(): void { let a = new A(1); look(a, a); }
export function main(): void {}