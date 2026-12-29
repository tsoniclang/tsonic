import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
function sizes(input:uint32):void{new uint32[4294967295]();const made: (Index<4>|null)[2] = [tryIndex<4>(input),null];}export function main(): void {}