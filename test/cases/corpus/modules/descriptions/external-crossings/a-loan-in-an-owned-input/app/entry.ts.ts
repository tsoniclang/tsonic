import { part } from "./native.ts";
class See { v: borrow<int32, v>; constructor(v: int32) { this.v = v; } }
export function run(x: int32): int32 { return part<See>(new See(x)); }