import { Arc } from "common:arc";
import { Map } from "common:collections";
class H { a: (() => int32)[]; b: Map<int32, () => int32>; constructor() { this.a = []; this.b = new Map<int32, () => int32>(); } all(this: mut<H>): mut<(() => int32)[]> { return this.a; } }
export function run(): Map<int32, () => int32> { let h = new H(); const n = new Arc<int32>(1); let fresh: (() => int32)[] = [() => n.value]; replace(h.all(), move(fresh)); return replace(h.b, new Map<int32, () => int32>()); }