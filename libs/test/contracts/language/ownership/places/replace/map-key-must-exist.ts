import { Map } from "common:collections";
function next(n:mut<int32>):int32{n=1;return 7;}
export function run():int32{let x=new Map<int32,int32>();let n:int32=0;try{replace(x[2],next(n));}catch(e){return n*10+int32(x.len());}return 9;}