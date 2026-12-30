interface Shape {
    area(): int32;
}
class Tile implements Shape {
    area(): int32 {
        return 4;
    }
}
type Same<X, V extends X> = V;
function measure(value: Same<Shape>): int32 {
    return value.area();
}
export function run(): int32 {
    return measure(new Tile());
}
