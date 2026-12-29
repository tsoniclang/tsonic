import { RegExp, literal } from "common:pattern";
export function run(t: string): boolean { return new RegExp("a").test(t) && new RegExp("a", "i").test(t); }