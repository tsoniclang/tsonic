import { at16, offset16 } from "common:text";
export function run(text: string, n: uint32): uint32 | null { const at = text.at16(n); return at === null ? null : text.offset16(at); }