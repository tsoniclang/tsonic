class A { private constructor() { } private constructor(n: int32) { } }
export function f(): void { const a = new A(1); }