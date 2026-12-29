import { join, split } from "common:text";
export function run(): string { let parts = "a b".split(" "); parts.push("c"); parts[0] = "x"; return parts.join(""); }