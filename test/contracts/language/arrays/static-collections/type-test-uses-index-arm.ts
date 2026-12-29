import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
const arm:Index<3>|Index<4>|null=tryIndex<4>(0);
const lower:boolean=is<Index<3>>(arm);
const exact:boolean=is<Index<4>>(arm);
export function main(): void {}
export function readLower():boolean{return lower;}
export function readExact():boolean{return exact;}