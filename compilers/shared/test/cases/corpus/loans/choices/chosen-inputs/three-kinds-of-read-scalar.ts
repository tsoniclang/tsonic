class K{n:int32;constructor(n:int32){this.n=n;}}
function pick(flag:boolean,x:K,key:string,i:int32):borrow<K>{return x;}
export function run():int32{const k=new K(11);return pick(false,k,"y",3).n;}