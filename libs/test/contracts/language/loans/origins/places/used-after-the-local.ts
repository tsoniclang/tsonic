import { Arc } from "common:arc";
class L { n: int32; f: (() => int32)[]; constructor() { this.n = 1; this.f = []; } all(this: mut<L>): mut<(() => int32)[]> { return this.f; } }
export function run(): int32 { let h = new L(); { const n = new Arc<int32>(1); h.all().push(() => n.value); } return h.f[0](); }