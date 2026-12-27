class K{n:int32;constructor(n:int32){this.n=n;}}
function pick(x:K,y:mut<int32>,key:string):mut<int32>{return y;}
export function run():int32{const k=new K(13);let y=3;let z:mut<int32>=pick(k,y,"z");z=5;return y;}