import { Arc } from "common:arc";
class View implements Clone { n: borrow<Arc<int32>>; constructor(n: Arc<int32>) { this.n = n; } }
class V { f: View | null; constructor(f: owned<View | null>) { this.f = move(f); } }
export function run<S extends Clone, T extends Clone>(t: owned<T>, s: owned<S>, g: (t: mut<T>) => mut<V, t>, to: (t: owned<T>) => S): void { let x = move(s); { const n = new Arc<int32>(1); let y = move(t); g(y).f = new View(n); x = to(move(y)); } const z = move(x); }