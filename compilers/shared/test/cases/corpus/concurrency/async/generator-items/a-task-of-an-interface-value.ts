import { later } from "./turn";
interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
async function make(): Task<Shape> { await later(); return new Square(); }
export async function run(): Task<int32> { const shape = await make(); return shape.area(); }