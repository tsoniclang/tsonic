import { Arc } from "common:arc";
type Many<T> = T[];
type One<T> = T;
class A<F extends typefn<1>, T> { f: F<T>; constructor(f: owned<F<T>>) { this.f = move(f); } }
class W { a: A<One, () => int32>[]; constructor() { this.a = []; } }
export function run(): W { const n = new Arc<int32>(1); let w = new W(); w.a.push(new A<One, () => int32>(() => n.value)); return move(w); }