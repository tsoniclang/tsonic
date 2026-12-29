import { Arc } from "common:arc";
class E { f: () => int32; constructor() { this.f = () => 1; } }
class H { a: E[]; b: E[]; constructor() { this.a = [new E()]; this.b = []; } all(this: mut<H>): mut<E[]> { return this.a; } }
export function run(): E[] { let h = new H(); const n = new Arc<int32>(1); h.all()[0].f = () => n.value; return replace(h.b, []); }