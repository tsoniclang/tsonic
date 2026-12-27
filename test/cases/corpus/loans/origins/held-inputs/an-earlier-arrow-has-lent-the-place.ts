function put(a:mut<int32>,v:int32):void{a=v;}
export function run():int32{let x:int32=3;let bump=():int32=>{x=6;return 2;};put(x,bump());return x;}