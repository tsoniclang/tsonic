function swap(a:mut<int32>,b:mut<int32>):void{const t=a+0;a=b;b=t;}
export function run():int32{let x={a:2,b:3};swap(x.a,x.b);return x.a*10+x.b;}