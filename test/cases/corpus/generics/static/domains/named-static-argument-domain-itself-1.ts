const size:uint32=4;type Domain<N extends comptime<uint32>>=uint32;function width<M extends comptime<Domain<size>>>():uint32{return M;}const named=width<size>();const literal=width<4>();export function main(): void {}
export function readNamed():uint32{return named;}
export function readLiteral():uint32{return literal;}