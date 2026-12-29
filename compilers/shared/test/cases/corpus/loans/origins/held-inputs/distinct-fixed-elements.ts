function swap(a:mut<int32>,b:mut<int32>):void{const t=a+0;a=b;b=t;}
export function run():int32{let x:int32[2]=[2,3];swap(x[0],x[1]);return x[0]*10+x[1];}