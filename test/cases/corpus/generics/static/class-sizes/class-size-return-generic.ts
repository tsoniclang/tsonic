class Ring<N extends comptime<uint32>> { static readonly size: uint32 = N * 2; buffer(): int32[Ring.size] { return new int32[Ring.size](); } }
function f<M extends comptime<uint32>>(): uint32 { const item = new Ring<M>(); const row = item.buffer(); return row.slice(0).count; }
export function run(): uint32 { return f<4>(); }