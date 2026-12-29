import { end, offset16 } from "common:text";
export function run(a: string, b: string): uint32 { return a.offset16(b.end()); }