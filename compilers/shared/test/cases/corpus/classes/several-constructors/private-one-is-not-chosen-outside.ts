class A { n: int32; private constructor(n: int32) { this.n = n; } constructor(s: string) { this.n = 2; } }
export function f(): int32 { return new A(1).n; }