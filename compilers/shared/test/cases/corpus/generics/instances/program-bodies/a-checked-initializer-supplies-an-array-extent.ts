type Row = int32[size];
const size: uint32 = width(1);
function width(n: uint32): uint32 { return n * 2; }
export function run(): int32 {
    const row: Row = [7, 42];
    return row[size - 1];
}