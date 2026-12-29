import { join } from "common:text";
export function run(): string { let a: string[] = ["a"]; try { a.insert(2, "x"); } catch { a.push("y"); } return a.join(""); }