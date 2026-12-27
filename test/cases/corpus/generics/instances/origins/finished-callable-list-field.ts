type Many<T> = T[];
class A<F extends typefn<1>, T> { f: F<T>; constructor(f: owned<F<T>>) { this.f = move(f); } }
class W { a: A<Many, int32>; constructor() { this.a = new A<Many, int32>([1]); } }
function same(w: owned<W>): W { return move(w); }
export function run(): uint32 { const f = same; let w = f(new W()); return w.a.f.count; }