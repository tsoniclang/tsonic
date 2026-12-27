const extent: uint32 = 4;
interface Sized<N extends comptime<uint32>> { size(): uint32; }
class Four implements Sized<extent> { size(): uint32 { return extent; } }
class Other implements Sized<4> { size(): uint32 { return 2 + 2; } }
function read<T extends Sized<4>>(item: T): uint32 { return item.size(); }
export function run(): uint32 { return 10 * read(new Four()) + read(new Other()); }