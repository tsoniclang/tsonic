import { look } from "./native.ts";
class Edit { v: mut<int32, v>; constructor(v: mut<int32>) { this.v = v; } }
function wrap<T>(x: int32): origins<T, x> { return look<T>(x); }
export function run(x: int32): void { const e = wrap<Edit>(x); }