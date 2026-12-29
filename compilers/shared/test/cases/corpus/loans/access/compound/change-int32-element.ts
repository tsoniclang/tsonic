function change(q:mut<int32>):int32{q=3;return 3;}
export function run():int32{let a:int32[]=[3];a[0]+=change(a[0]);return a[0];}