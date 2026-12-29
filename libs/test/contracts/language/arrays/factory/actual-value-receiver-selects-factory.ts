import { Index } from "common:index";
class Local{from<N extends comptime<uint32>>(input:uint32):boolean{return true;}}
function shadow(Index:Local):boolean{return Index.from<2>(0);}
function group():void{const size:uint32=2;((Index).from)<size>(1);}export function main(): void {}