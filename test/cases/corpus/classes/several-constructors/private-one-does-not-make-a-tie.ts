class A { n: int32; private constructor(n: int16) { this.n = 1; } constructor(n: uint16) { this.n = 2; } }
export function run(): int32 { return new A(1).n; }