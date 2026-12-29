import { slice, start } from "common:text";
export function run(a: string, b: string): string { return b.slice((a + "b").start()); }