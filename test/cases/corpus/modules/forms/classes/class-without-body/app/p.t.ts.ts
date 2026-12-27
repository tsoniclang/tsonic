export class A { private n: int32; private constructor() { this.n = 1; } get(): int32 { return this.n; } private static of(): A { return new A(); } }
export function make(): A { return make(); }