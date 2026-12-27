function put(a:mut<int32>,v:int32):void{a=v;}
function inc(n:int32):int32{return n+1;}
export function run():int32{let x:int32=3;let f=():void=>{put(x,inc(x));};f();return x;}