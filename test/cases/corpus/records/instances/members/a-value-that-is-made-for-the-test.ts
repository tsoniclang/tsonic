type A = { a: int32 }; type B = { b: int32 }; type C = { c: int32 }; type D = { a: int32, c: int32 };
class Count { n: int32; constructor() { this.n = 0; } }
function make<T extends ImplicitlyCopyable>(c: mut<Count>, x: T): origins<T, x> { c.n += 1; return x; }
function f<T extends ImplicitlyCopyable>(c: mut<Count>, x: T): int32 { if (has<A>(make<T>(c, x))) { if (has<A>(x)) return 1; return 2; } return 3; }
export function run(): int32 { let c = new Count(); const r = f<A | B>(c, { a: 1 }) * 100 + f<A | B>(c, { b: 1 }) * 10 + f<A>(c, { a: 1 }); return r * 10 + c.n; }