import { Arc } from "common:arc";
class H { a: (() => int32)[]; b: (() => int32)[]; constructor() { this.a = []; this.b = []; } all(this: mut<H>): mut<(() => int32)[]> { return this.a; } }
export function run(): (() => int32)[] { let h = new H(); const n = new Arc<int32>(1); let fresh: (() => int32)[] = [() => n.value]; replace(h.all(), move(fresh)); return replace(h.b, []); }