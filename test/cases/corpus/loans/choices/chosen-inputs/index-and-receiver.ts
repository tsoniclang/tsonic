class K{n:int32;constructor(n:int32){this.n=n;}}
class Row{data:K[];constructor(){this.data=[new K(7)];} get(i:uint32):borrow<K>{return this.data[i];}}
export function run():int32{const r=new Row();return r.get(0).n;}