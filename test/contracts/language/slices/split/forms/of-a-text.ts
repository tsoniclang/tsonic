import { split } from "common:text";
export function run(): string { const [a, b] = "x,y".split(","); return `${b}${a}`; }