import { Arc } from "common:arc";
class In { f: () => int32; constructor() { this.f = () => 1; } }
class C { i: int32[]; constructor() { this.i = []; } }
function at(c: mut<C>): mut<In> { throw new Error("no place"); }
export function run(): C { let c = new C(); const n = new Arc<int32>(1); at(c).f = () => n.value; return move(c); }