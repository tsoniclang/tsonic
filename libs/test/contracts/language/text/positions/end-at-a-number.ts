import { slice, start } from "common:text";
export function run(x: string): string { return x.slice(x.start(), 1); }