import { join } from "common:text";
export function run(i: uint32): string { let a: string[] = ["a", "b", "c"]; a.insert(i, "x"); return a.join(""); }