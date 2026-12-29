import { split } from "common:text";
export function run(): string { const [a, b]: string[] = "x,y".split(","); return `${b}${a}`; }