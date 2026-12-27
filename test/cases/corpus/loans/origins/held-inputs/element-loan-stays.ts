function put(a:mut<int32>,v:int32):borrow<int32,v>{a=v;return v;}
export function run():int32{let a:int32[]=[3];put(a[0],a[0]);return a[0];}