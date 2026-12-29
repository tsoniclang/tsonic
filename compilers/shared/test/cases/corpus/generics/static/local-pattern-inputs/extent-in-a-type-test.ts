class Dim<Extent extends comptime<uint32>>{}
function probe(value:Dim<4>|Dim<6>):boolean{const size:uint32=4;return is<Dim<size>>(value);}
export function four():boolean{return probe(new Dim<4>());}
export function six():boolean{return probe(new Dim<6>());}