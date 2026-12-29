import { end, find } from "common:text";
export function run(a: string, b: string): boolean { return a.find("x", b.end()) === null; }