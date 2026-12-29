import { join } from "common:text";
export function run(): string { const a = ["b", "c"]; const l: string[] = ["a", ...a, "d"]; return l.join(""); }