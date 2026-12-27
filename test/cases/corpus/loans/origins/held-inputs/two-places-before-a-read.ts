function both(a:mut<int32>,b:mut<int32>,n:int32):void{a=n;b=n+1;}
export function run():int32{let x:int32=3;let y:int32=2;both(x,y,x+y);return x*10+y;}