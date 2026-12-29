import { end, offset8 } from "common:text";
export function run(a: string, b: string): uint32 { return a.offset8(b.end()); }