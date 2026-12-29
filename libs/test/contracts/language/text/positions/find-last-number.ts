import { Position, findLast } from "common:text";
export function run(x: string): Position | null { return x.findLast(1); }