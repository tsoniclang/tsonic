type mut<T> = T;
function read(value: mut<int32>): int32 { return value + 1; }
export function run(): int32 { return read(4); }