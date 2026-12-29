import { Map } from "common:collections";
function made(): int32 { let a = new Map<string, int32>(); return a["x"]; }
const n: int32 = comptime(made());