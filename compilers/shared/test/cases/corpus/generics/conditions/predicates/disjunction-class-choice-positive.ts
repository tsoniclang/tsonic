class Circle {
    code(): int32 {
        return 3;
    }
}
class Square {}
type Either<T extends Circle | Square> = T;
function take(value: Either<Circle>): int32 {
    return value.code();
}
export function run(): int32 {
    return take(new Circle());
}
