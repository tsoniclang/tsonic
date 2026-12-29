import { Arc } from "common:arc";
import { Map } from "common:collections";
class H { a: (() => int32)[]; b: Map<int32, () => int32>; constructor() { this.a = []; this.b = new Map<int32, () => int32>(); } all(this: mut<H>): mut<(() => int32)[]> { return this.a; } }
export function run(): Map<int32, () => int32> { let h = new H(); const n = new Arc<int32>(1); h.a.push(() => 1); h.all()[0] = () => n.value; return replace(h.b, new Map<int32, () => int32>()); }