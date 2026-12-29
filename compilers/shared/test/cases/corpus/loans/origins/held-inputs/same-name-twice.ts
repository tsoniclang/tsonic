function swap(a:mut<int32>,b:mut<int32>):void{const t=a+0;a=b;b=t;}
export function run():int32{let x:int32=3;swap(x,x);return x;}