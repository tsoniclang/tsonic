import { Arc } from "common:arc";
class In { f: () => int32; constructor() { this.f = () => 1; } }
function pick(b: boolean, x: mut<In>, y: mut<In>): mut<In, x | y> { return b ? x : y; }
export function run(b: boolean): In { let a = new In(); let c = new In(); const n = new Arc<int32>(1); pick(b, a, c).f = () => n.value; return move(c); }