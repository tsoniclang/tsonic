import { turn } from "./native.ts";
class See { v: borrow<int32, v>; constructor(v: int32) { this.v = v; } }
class Edit { v: mut<int32, v>; constructor(v: mut<int32>) { this.v = v; } }
export function run(): int32 { let x: int32 = 1; return turn<Edit, See>(new Edit(x)).v; }