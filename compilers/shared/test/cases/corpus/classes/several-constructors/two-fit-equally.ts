class A { n: int32; constructor(n: int16) { this.n = 1; } constructor(n: uint16) { this.n = 2; } }
export function f(): int32 { return new A(10).n; }