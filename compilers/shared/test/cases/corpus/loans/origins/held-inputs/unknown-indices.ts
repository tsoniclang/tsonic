function swap(a:mut<int32>,b:mut<int32>):void{const t=a+0;a=b;b=t;}
function f(a:mut<int32[]>,i:uint32,j:uint32):void{swap(a[i],a[j]);}
export function run():int32{let x:int32[]=[2,3];f(x,0,1);return x[0];}