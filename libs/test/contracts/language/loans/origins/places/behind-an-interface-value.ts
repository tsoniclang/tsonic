import { Arc } from "common:arc";
class In { f: () => int32; constructor() { this.f = () => 1; } }
interface Lend { at(this: mut<this>): mut<In>; }
class V implements Lend { i: mut<In>; constructor(i: mut<In>) { this.i = i; } at(this: mut<V>): mut<In> { return this.i; } }
export function run(): In { let i = new In(); const n = new Arc<int32>(1); { let v: Lend = new V(i); v.at().f = () => n.value; } return move(i); }