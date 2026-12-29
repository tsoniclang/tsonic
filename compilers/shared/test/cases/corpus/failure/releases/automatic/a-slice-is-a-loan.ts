function read(items: Slice<int32>): int32 { const part: borrow<Slice<int32>> = items; return part[0]; }
export function run(): int32 { const items: int32[] = [1]; return read(items); }