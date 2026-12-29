function put(a:mut<int32>,v:int32):void{a=v;}
function setValue(a:mut<int32>,v:owned<int32>):void{a=v+2;}
export function run():int32{let a:int32[]=[3];setValue(a[0],a[0]);return a[0];}