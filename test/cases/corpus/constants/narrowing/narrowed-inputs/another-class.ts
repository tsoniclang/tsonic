class A { readonly n: uint32; constructor(n: uint32) { this.n = n; } }
class B { readonly s: string; constructor(s: string) { this.s = s; } }
function make(): A | B { return new B("z"); }
function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const x: A | B = comptime(make()); if (is<A>(x)) { return comptime(p(x.n)); } return 1; }