function pick(op:(x:boolean)=>boolean):int32{return 0;}
function pick(op:(x:int32)=>int32):int32{return op(int32(7));}
function probe(outer:int32):int32{return pick(x=>{return outer+x;});}
export function run(outer:int32):int32{return probe(outer);}