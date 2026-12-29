import { RegExp, literal } from "common:pattern";
export function run(t: string, r: RegExp): string { return r.source; }