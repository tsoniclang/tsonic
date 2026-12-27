function put(a:mut<int32>,v:int32):void{a=v;}
export function run():int32{const f:(a:mut<int32>,v:int32)=>void=put;let x:int32=3;f(x,x+2);return x;}