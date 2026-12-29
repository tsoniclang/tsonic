export function list(position: uint32): int32 { const items: int32[] = [1, 2]; const seen: borrow<Slice<int32>> = items.slice(0); return seen[position]; }
export function array(position: uint32): int32 { const items: int32[2] = [1, 2]; const seen: borrow<Slice<int32>> = items.slice(0); return seen[position]; }
export function slice(position: uint32): int32 { const items: int32[] = [1, 2]; const seen: borrow<Slice<int32>> = items.slice(1); return seen[position]; }
