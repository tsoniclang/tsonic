function grow(x:mut<int32[]>):uint32{x.add(7);return 1;}
export function run():int32{let a:int32[]=[1,2];a.exchange(0,grow(a));return a[0];}