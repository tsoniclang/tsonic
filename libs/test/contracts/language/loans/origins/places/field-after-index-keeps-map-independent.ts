import { Arc } from "common:arc";
import { Map } from "common:collections";
class E { f: () => int32; constructor() { this.f = () => 1; } }
class H { a: E[]; b: Map<int32, () => int32>; constructor() { this.a = [new E()]; this.b = new Map<int32, () => int32>(); } all(this: mut<H>): mut<E[]> { return this.a; } }
export function run(): Map<int32, () => int32> { let h = new H(); const n = new Arc<int32>(1); h.all()[0].f = () => n.value; return replace(h.b, new Map<int32, () => int32>()); }