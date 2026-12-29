import { Index } from "common:index";
const four:uint32=4;
function keep<N extends comptime<uint32>>(items:float32[N],index:Index<N>):void{}
function run(items:float32[four],index:Index<4>,more:float32[8],other:Index<8>):void{
    const local:uint32=4;
    keep<4>(items,index);
    keep<local>(items,index);
    keep<four>(items,index);
    keep<8>(more,other);
}export function main(): void {}