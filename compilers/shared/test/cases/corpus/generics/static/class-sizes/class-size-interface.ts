interface Window<K extends comptime<uint32>> { make(): int32[K]; }
class Ring<N extends comptime<uint32>> implements Window<Ring.size> { static readonly size: uint32 = N * 2; make(): int32[Ring.size] { return new int32[Ring.size](); } }
export function run(): uint32 { const a: int32[8] = new Ring<4>().make(); let total: uint32 = 0; for (const x of a) total += 1; return total; }