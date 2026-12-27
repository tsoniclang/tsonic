function put(a:mut<int32>,v:int32):void{a=v;}
function change(n:mut<int32>):int32{n=8;return 1;}
export function run():int32{let x:int32=3;put(x,change(x));return x;}