@reference class Camera {}
class Box<T> {}
function read(nested: Box<Box<Camera>>, n: int32): int32 {
    const v\u0061lue = n >> 1;
    return value;
}
export function run(): int32 {
    const nested = new Box<Box<Camera>>();
    return read(nested, 20);
}