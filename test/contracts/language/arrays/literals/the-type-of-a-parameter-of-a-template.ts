import { Index } from "common:index";
function size<T, N extends comptime<uint32>>(a: T[N], i: Index<N>): uint32 { return N; }
export function run(i: Index<3>): uint32 { return size([4, 5, 6], i); }