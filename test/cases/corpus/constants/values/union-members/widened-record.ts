type Pair = { x: int32, y: int32 };
const point: Pair = { x: 2, y: 7 };
function read(value: Pair | null): int32 {
    const other = value.clone();
    return other === null ? 0 : other.x + other.y;
}
function test(): int32 {
    const value: borrow<Pair | null> = point;
    return read(value);
}
export function run(): int32 { return comptime(test()); }