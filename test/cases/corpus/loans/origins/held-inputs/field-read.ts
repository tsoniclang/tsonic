class Box{n:int32;constructor(){this.n=3;}}
function put(a:mut<int32>,v:int32):void{a=v;}
export function run():int32{let b=new Box();put(b.n,b.n+1);return b.n;}