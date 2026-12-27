function accept(value:owned<int32>):int32{return value;}
export function choose(flag:boolean,left:int32,right:int32):int32{return accept(flag?left:right);}
export function fallback(input:int32|null,other:int32):int32{return accept(input??other);}