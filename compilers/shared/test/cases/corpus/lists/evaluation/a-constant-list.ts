const list: int32[] = comptime(made());
function made(): int32[] { let a: int32[] = [5]; a.push(6); return move(a); }
const n: uint32 = comptime(list.len() + uint32(list[1]));
export function run(): void { const a: int32[n] = []; }