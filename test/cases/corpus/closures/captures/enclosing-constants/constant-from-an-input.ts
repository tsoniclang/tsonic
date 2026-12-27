function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(k: uint32): void { const n: uint32 = k; const f = (): void => { q<n>(); }; }