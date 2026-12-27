import { later } from "./turn";
interface Shape { area(): int32; }
class Square implements Shape { area(): int32 { return 1; } }
async function pause(): Task<int32> { await later(); return 1; }
async function open(): Task<Shape> { return new Square(); }
export async function run(): Task<int32> { const shape = await open(); const n = await pause(); return shape.area() + n; }