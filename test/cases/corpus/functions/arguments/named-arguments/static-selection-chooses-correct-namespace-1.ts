type size=string;const size=uint32(3);const ordinary=test<size>();const named=width<size>();function test<T>():boolean{return is<T>("text");}function width<N extends comptime<uint32>>():uint32{return N;}export function main(): void {}
export function readOrdinary():boolean{return ordinary;}
export function readNamed():uint32{return named;}