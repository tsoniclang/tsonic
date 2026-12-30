import { comptime } from "lang:comptime";
function sum<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 {
    return A + B;
}
type Broken = float32[sum<4294967295, 1>];
export function run(): int32 {
    return 0;
}
