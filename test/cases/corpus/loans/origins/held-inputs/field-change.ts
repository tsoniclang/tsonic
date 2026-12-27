class Box{n:int32;constructor(){this.n=3;}}
function put(a:mut<int32>,v:int32):void{a=v;}
function change(n:mut<int32>):int32{n=8;return 1;}
export function run():int32{let b=new Box();put(b.n,change(b.n));return b.n;}