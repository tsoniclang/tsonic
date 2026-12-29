import { join } from "common:text";
export function run(): string { const parts: string[] = []; const one: string[] = ["a"]; return parts.join(", ") + one.join(", "); }