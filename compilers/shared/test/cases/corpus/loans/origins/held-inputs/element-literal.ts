function put(a:mut<int32>,v:int32):void{a=v;}
export function run():int32{let a:int32[]=[3];put(a[0],5);return a[0];}