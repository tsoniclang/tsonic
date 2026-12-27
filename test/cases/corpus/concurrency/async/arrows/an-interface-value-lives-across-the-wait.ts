async function pause(): Task<int32> { return 1; }
interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
export async function run(): Task<int32> { const f = async (shape: owned<Shape>): Task<int32> => { await pause(); return shape.area(); }; return await f(new Square()); }