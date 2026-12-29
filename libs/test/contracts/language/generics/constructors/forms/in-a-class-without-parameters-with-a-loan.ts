import { Arc } from "common:arc";
type Many<T> = T[];
type One<T> = T;
class A<F extends typefn<1>, T> { f: F<T>; constructor(f: owned<F<T>>) { this.f = move(f); } }
class W { a: A<Many, () => int32>; constructor() { this.a = new A<Many, () => int32>([() => 1]); } }
export function run(): W { const n = new Arc<int32>(1); let w = new W(); w.a.f.push(() => n.value); return move(w); }