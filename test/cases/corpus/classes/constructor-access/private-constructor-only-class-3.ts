class A { n: int32; public constructor(n: int32) { this.n = n; } }
export function f(): int32 { return new A(4).n; }