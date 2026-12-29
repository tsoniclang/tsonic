import { hold } from "./native.ts";
class Edit { v: mut<int32, v>; constructor(v: mut<int32>) { this.v = v; } }
export function run(): int32 { let x: int32 = 1; { let e = hold<Edit>(x); e.v = 2; } return x; }