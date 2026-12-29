import { Index } from "common:index";
function tryIndex<N extends comptime<uint32>>(n: uint32): Index<N> | null {
    try { return Index.from<N>(n); } catch { return null; }
}
const zero:boolean=is<Index<4>>(tryIndex<4>(0));
const three:boolean=is<Index<4>>(tryIndex<4>(3));
const four:boolean=is<Index<4>>(tryIndex<4>(4));
const empty:boolean=is<Index<0>>(tryIndex<0>(0));
export function main(): void {}
export function readZero():boolean{return zero;}
export function readThree():boolean{return three;}
export function readFour():boolean{return four;}
export function readEmpty():boolean{return empty;}