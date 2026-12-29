import { Arc } from "common:arc";
import { Owner } from "files";
class In { f: () => int32; constructor() { this.f = () => 1; } }
function at(c: mut<Owner>): mut<In> { throw new Error("missing"); }
export function run(x: owned<Owner>): Owner { let c = move(x); const n = new Arc<int32>(1); at(c).f = () => n.value; return move(c); }