interface Shape { area(): int32; }
class View implements Shape { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } area(): int32 { return this.n; } }
async function pause(): Task<int32> { return 1; }
async function later(shape: owned<Shape>): Task<int32> { const n = await pause(); return shape.area() + n; }
export function run(n: int32): Task<int32> { return later(new View(n)); }