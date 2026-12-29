import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
const width:uint32=4;
function forward<N extends comptime<uint32>>(value:uint32):Index<N>|null{return tryIndex<N>(value);}
function run(value:uint32):void{
    tryIndex<4>(4);
    tryIndex<0>(0);
    tryIndex<width>(value);
    forward<4>(value);
}export function main(): void {}