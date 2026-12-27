import { point } from "files";
export function run(): int32 { const value = point(23); return value.y === null ? value.x : 0; }