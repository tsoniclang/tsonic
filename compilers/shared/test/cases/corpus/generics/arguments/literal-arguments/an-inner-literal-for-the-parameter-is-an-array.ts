function first<T>(rows: T[], read: (row: T) => int32): int32 { return read(rows[1]); }
export function run(): int32 { return first([[1, 2], [3, 4]], (row: int32[2]) => row[1]); }