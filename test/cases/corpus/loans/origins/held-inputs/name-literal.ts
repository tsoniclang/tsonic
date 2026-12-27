function put(a:mut<int32>,v:int32):void{a=v;}
export function run():int32{let x:int32=3;put(x,5);return x;}