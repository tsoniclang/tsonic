function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): void { let n: uint32 = 2; const f = (): void => { q<n>(); }; }