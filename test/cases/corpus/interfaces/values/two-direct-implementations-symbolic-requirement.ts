
interface Shape { area(): int32; }
class UnitSquare implements Shape { area(): int32 { return 1; } }
class Tile implements Shape { area(): int32 { return 4; } }
function measure<T extends Shape>(s: T): int32 { return s.area(); }
function read(s: Shape): int32 { return s.area(); }
function pick(large: boolean): Shape {
    if (large) return new Tile();
    return new UnitSquare();
}
const large = comptime(read(pick(true)));
const small = comptime(read(pick(false)));
export function main(): void {
    measure(new Tile());
    measure(new UnitSquare());
    measure<Shape>(pick(true));
    read(pick(false));
}
