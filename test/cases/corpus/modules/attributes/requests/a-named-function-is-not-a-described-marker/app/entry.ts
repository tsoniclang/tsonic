import { Table as Data } from "./mapping";
attr(Data("points", { schema: "public" }));
class Point { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 { return 6; }