class Box{n:int32;constructor(){this.n=3;}}
function put(a:mut<int32>,v:int32):borrow<int32,v>{a=v;return v;}
export function run():int32{let b=new Box();put(b.n,b.n);return b.n;}