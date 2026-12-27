function twice(n: int32): int32 { return n * 2; }

export function read(n: int32): int32 {
    const size = twice(1);
    const filled = (x: int32): int32[size] => [x, 3];
    const sum = (row: int32[size]): int32 => row[0] + row[1];
    return sum(filled(n));
}