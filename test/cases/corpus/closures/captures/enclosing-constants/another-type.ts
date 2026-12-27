function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): void { const n: int32 = 2; const f = (): void => { q<n>(); }; }