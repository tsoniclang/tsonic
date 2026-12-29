import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
function run(value:uint32):boolean{return comptime(is<Index<4>>(tryIndex<4>(value)));}export function main(): void {}