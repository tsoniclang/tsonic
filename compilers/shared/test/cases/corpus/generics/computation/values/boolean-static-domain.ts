import { comptime } from "lang:comptime";
function sum<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 { return A + B; }
type Bad = float32[sum<true, 3>];
export function run(): int32 { return 0; }
