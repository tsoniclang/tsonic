class K{n:int32;constructor(n:int32){this.n=n;}}
type Index = uint32;
function pick(i:Index,x:K):borrow<K>{return x;}
export function run():int32{const k=new K(13);return pick(0,k).n;}