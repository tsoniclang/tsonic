import { comptime } from "lang:comptime";
function sum<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 { return A + B; }
type Joined<A extends comptime<uint32>, B extends comptime<uint32>> = float32[sum<A, B>];
function accept(values: float32[5]): int32 { return 5; }
export function run(): int32 {
    const first: Joined<2, 3> = new float32[sum<2, 3>]();
    const second: Joined<2, 3> = new float32[sum<2, 3>]();
    return accept(first) + accept(second);
}
