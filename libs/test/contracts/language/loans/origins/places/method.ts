import { Arc } from "common:arc";
class In { f: () => int32; constructor() { this.f = () => 1; } }
class H { n: int32; i: In; constructor() { this.n = 1; this.i = new In(); } at(this: mut<H>): mut<In> { return this.i; } }
export function run(): H { let h = new H(); const n = new Arc<int32>(1); h.at().f = () => n.value; return move(h); }