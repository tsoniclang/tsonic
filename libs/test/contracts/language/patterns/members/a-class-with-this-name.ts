import { literal } from "common:pattern";
class Match { x: int32; constructor() { this.x = 1; } }
export function run(): int32 { return new Match().x; }