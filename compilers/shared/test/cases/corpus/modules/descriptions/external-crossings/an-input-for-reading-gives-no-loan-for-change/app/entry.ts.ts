import { look } from "./native.ts";
class Edit { v: mut<int32, v>; constructor(v: mut<int32>) { this.v = v; } }
export function run(x: int32): void { const e = look<Edit>(x); }