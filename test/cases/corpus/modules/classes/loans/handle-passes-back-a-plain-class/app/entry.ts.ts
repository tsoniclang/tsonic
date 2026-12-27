import { Cell } from "./native.ts";
class C { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { const s = new Cell(); const value = s.get<C>(new C(18)); return value.n; }