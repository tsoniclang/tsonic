function q<M extends comptime<uint32>>(): uint32 { return M; }
export function run(x: uint32): uint32 { const n = x; return q<n>(); }
export function other(x: Nope): void {}