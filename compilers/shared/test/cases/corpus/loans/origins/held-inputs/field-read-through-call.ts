class Box{n:int32;constructor(){this.n=3;}}
function put(a:mut<int32>,v:int32):void{a=v;}
function inc(n:int32):int32{return n+1;}
export function run():int32{let b=new Box();put(b.n,inc(b.n));return b.n;}