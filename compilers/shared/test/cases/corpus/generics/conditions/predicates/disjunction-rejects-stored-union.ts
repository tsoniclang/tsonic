class Circle {}
class Square {}
function either<T extends Circle | Square>(): int32 {
    return 0;
}
export function run(): int32 {
    return either<Circle | Square>();
}
