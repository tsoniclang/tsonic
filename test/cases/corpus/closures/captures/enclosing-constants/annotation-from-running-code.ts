function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(n: uint32): uint32 { const f = (): uint32 => { const x: uint8[n] = [1, 2]; return uint32(x[1]); }; return 0; }