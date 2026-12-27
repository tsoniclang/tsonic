type Width=uint32;type Identity<T>=T;type Domain=Identity<Width>;function width<N extends comptime<Domain>>():Width{return N;}const literal=width<4>();const bits:Width=4;const named=width<bits>();export function main(): void {}
export function readLiteral():uint32{return literal;}
export function readNamed():uint32{return named;}