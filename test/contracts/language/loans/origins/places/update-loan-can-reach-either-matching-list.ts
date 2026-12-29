import { Arc } from "common:arc";
class H { a: (() => int32)[]; b: (() => int32)[]; constructor() { this.a = []; this.b = []; } all(this: mut<H>): mut<(() => int32)[]> { return this.a; } }
export function run(): (() => int32)[] { let h = new H(); const n = new Arc<int32>(1); h.a.push(() => 1); h.all()[0] = () => n.value; return replace(h.b, []); }