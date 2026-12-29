import { slice, start } from "common:text";
export function run(a: string, b: string): string { return a.slice(b.start()); }