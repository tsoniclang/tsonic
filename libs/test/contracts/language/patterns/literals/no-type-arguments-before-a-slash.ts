import { literal } from "common:pattern";
export function run(a: int32, b: int32): boolean { return a < b / (a > (2) ? 1 : 2); }