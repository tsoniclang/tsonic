class Box{n:int32;constructor(){this.n=3;}}
function put(a:mut<int32>,v:int32):void{a=v;}
function setValue(a:mut<int32>,v:owned<int32>):void{a=v+2;}
export function run():int32{let b=new Box();setValue(b.n,b.n);return b.n;}