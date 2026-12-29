import { Index } from "common:index";
const width:uint32=4;
const wide:boolean=is<Index<width>>(Index.from<width>(3));
function bounded<N extends comptime<uint32>>():boolean{return comptime(is<Index<N>>(Index.from<N>(0)));}
const generic:boolean=bounded<4>();
const empty:boolean=bounded<0>();
export function main(): void {}
export function readWide():boolean{return wide;}
export function readGeneric():boolean{return generic;}
export function readEmpty():boolean{return empty;}