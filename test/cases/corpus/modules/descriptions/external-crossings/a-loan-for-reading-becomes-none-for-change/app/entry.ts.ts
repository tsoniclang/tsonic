import { turn } from "./native.ts";
class See { v: borrow<int32, v>; constructor(v: int32) { this.v = v; } }
class Edit { v: mut<int32, v>; constructor(v: mut<int32>) { this.v = v; } }
export function run(x: int32): void { const e = turn<See, Edit>(new See(x)); }