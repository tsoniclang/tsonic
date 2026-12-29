interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
async function pause(): Task<int32> { return 1; }
function area(shape: owned<Shape>, n: int32): int32 { return shape.area() + n; }
export async function run(): Task<int32> { return area(new Square(), await pause()); }