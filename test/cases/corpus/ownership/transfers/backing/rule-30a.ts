class A { a: int32; constructor() { this.a = 1; } }
class B { b: int32; constructor() { this.b = 2; } }
function useA(a: A): void {}
export function run(u: mut<A | B>): void { const prev = replace(u, new A()); if (is<A>(prev)) useA(prev); }