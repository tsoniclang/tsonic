import * as tools from "./tools";
export function run(): int32 { const point: tools.Point = new tools.Point(tools.ten); return tools.twice(point.x) + 1; }