import { Arc } from "common:arc";
class L { n: int32; f: (() => int32)[]; constructor() { this.n = 1; this.f = []; } all(this: mut<L>): mut<(() => int32)[]> { return this.f; } }
function some(h: mut<L>): mut<Slice<() => int32>> { return h.f; }
export function run(): L { let h = new L(); const n = new Arc<int32>(1); h.f.push(() => 1); some(h)[0] = () => n.value; return move(h); }