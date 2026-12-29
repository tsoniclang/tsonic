import { split } from "common:text";
export function run(): string { const [a, b = "none"] = "x".split(","); return `${a}${b}`; }