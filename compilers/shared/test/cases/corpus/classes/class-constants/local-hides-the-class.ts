class A { static readonly a: int32 = 1; }
class C { readonly a: int32; constructor() { this.a = 7; } }
export function run(): int32 { const A = new C(); return A.a; }