@reference class A { n: int32; constructor(n: int32) { this.n = n; } }
export function f(x: A | null, y: A): boolean { return x === y; }
export function main(): void {}