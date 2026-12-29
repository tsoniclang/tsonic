import { Position, find } from "common:text";
export function run(x: string): Position | null { return x.find(x, 1); }