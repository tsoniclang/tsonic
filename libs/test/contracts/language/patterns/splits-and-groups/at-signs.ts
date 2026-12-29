import { literal } from "common:pattern";
import { split } from "common:text";
export function run(t: string): string { let r = ""; for (const part of t.split(/[,;] */)) r += "<" + part + ">"; return r; }