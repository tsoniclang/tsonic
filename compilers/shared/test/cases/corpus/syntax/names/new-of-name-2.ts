function g<N extends comptime<uint32>>(): void { new N(); }
export function f(): void { g<2>(); }