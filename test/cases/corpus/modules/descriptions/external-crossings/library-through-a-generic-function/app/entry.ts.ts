import { size } from "files";
class Point { x: int32; constructor(x: int32) { this.x = x; } }
function wrap<T>(): int32 { return size<T>(); }
export function run(): int32 { return wrap<Point>(); }