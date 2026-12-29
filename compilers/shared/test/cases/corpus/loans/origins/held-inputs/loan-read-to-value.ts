function put(a:mut<int32>,v:int32):void{a=v;}
function setValue(a:mut<int32>,v:owned<int32>):void{a=v+2;}
export function run():int32{let x:int32=3;let p:mut<int32>=x;setValue(p,p);return p;}