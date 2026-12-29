function g<N extends comptime<uint32>>(): void { N(); }
export function f(): void { g<2>(); }