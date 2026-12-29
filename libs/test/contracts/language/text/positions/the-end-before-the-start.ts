import { end, slice, start } from "common:text";
export function run(a: string): string { return a.slice(a.end(), a.start()); }