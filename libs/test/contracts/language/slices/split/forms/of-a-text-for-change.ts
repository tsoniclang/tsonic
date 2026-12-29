import { split } from "common:text";
export function run(): string { let [a, b]: mut<string[]> = "x,y".split(","); return `${b}${a}`; }