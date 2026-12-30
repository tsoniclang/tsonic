interface Shape {
    area(): int32;
}
class Tile implements Shape {
    area(): int32 {
        return 4;
    }
}
type Same<X, V extends X> = V;
function take(value: Same<Shape, Tile>): int32 {
    return 1;
}
export function run(): int32 {
    return 0;
}
