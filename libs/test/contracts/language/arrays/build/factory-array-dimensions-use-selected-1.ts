import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
type Width=boolean;function run():void{const made: Width[Width] = [true,false];const local:uint32=2;const other: (Index<local>|null)[local] = [tryIndex<Width>(1),tryIndex<local>(2)];}const Width:uint32=size();function size():uint32{return 2;}export function main(): void {}