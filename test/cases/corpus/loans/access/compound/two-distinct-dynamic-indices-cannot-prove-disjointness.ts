function change(q:mut<int32>):int32{q=5;return 3;}
function f(a:mut<int32[]>,i:uint32,j:uint32):void{a[i]+=change(a[j]);}
export function run():int32{let a:int32[]=[1,2];f(a,0,1);return a[0];}