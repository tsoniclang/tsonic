class A { n: int32; private constructor(n: int32) { this.n = n; } static make(): A { return new A(4); } }
export function f(): int32 { return new A(4).n; }
export function main(): void {}