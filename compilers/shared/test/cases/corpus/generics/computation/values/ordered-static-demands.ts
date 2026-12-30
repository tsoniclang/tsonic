import { comptime } from "lang:comptime";
function digits<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 { return A * 10 + B; }
type Joined<A extends comptime<uint32>, B extends comptime<uint32>> = float32[digits<A, B>];
function accept(left: float32[23], right: float32[32]): int32 { return 55; }
export function run(): int32 {
    const forward: Joined<2, 3> = new float32[digits<2, 3>]();
    const reverse: Joined<3, 2> = new float32[digits<3, 2>]();
    return accept(forward, reverse);
}
