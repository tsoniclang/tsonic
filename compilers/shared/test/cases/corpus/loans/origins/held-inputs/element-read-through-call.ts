function put(a:mut<int32>,v:int32):void{a=v;}
function inc(n:int32):int32{return n+1;}
export function run():int32{let a:int32[]=[3];put(a[0],inc(a[0]));return a[0];}