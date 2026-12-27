class Dim<N extends comptime<uint32>>{size():uint32{return N;}}
function make<N extends comptime<uint32>>():Dim<N>{const extent=N;return new Dim<extent>();}
export function run():uint32{const size=uint32(3);const local=new Dim<size>();return local.size()*10+make<5>().size();}