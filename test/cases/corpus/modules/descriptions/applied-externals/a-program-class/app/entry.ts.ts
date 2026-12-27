import { same } from "./native.ts";
class Point { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 { return same(new Point(1)).x; }