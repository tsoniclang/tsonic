import { Arc } from "common:arc";
class In { f: () => int32; constructor() { this.f = () => 1; } }
class V { i: mut<In>; constructor(i: mut<In>) { this.i = i; } }
class W { v: mut<V>; constructor(v: mut<V>) { this.v = v; } }
function deep(w: mut<W>): mut<In> { return w.v.i; }
export function run(): In { let i = new In(); const n = new Arc<int32>(1); { let v = new V(i); let w = new W(v); deep(w).f = () => n.value; } return move(i); }