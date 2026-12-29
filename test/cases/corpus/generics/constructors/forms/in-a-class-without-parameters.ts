type Many<T> = T[];
type One<T> = T;
class A<F extends typefn<1>, T> { f: F<T>; constructor(f: owned<F<T>>) { this.f = move(f); } }
class W { a: A<Many, int32>; constructor() { this.a = new A<Many, int32>([1]); } }
function same(w: owned<W>): W { return move(w); }
export function run(n: int32): int32 { let w = same(new W()); w.a.f.push(n); return w.a.f[1]; }