import { size } from "files";
class Point { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 { return size<Point | null>(); }