import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
function touch(first:mut<uint32>,second:Index<2>|null):void{}function run(value:mut<uint32>):void{touch(value,tryIndex<2>(value));}export function main(): void {}