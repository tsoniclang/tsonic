function take(items: Indexed<int32>, position: uint32): int32 { return items.at(position); }
function made(): int32 { const items: int32[] = [1, 2]; return take(items, 2); }
export function run(): int32 { return comptime(made()); }