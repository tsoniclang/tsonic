import { literal } from "common:pattern";
export function run(t: string, n: int32): boolean { return n < (/>(x)/.test(t) ? 1 : 0); }