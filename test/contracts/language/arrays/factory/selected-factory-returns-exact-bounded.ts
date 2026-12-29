import { Index } from "common:index";
const width:uint32=4;
function forward<N extends comptime<uint32>>(value:uint32):Index<N>|null{return Index.from<N>(value);}
function run(value:uint32):void{
    Index.from<4>(4);
    Index.from<0>(0);
    Index.from<width>(value);
    forward<4>(value);
}export function main(): void {}