class Dim<Extent extends comptime<uint32>>{}
function probe<Extent extends comptime<uint32>>(value:Dim<4>|Dim<8>):boolean{return is<Dim<Extent>>(value);}
export function four():boolean{return probe<4>(new Dim<4>());}
export function eight():boolean{return probe<8>(new Dim<4>());}