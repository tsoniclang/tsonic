import { at8, offset8 } from "common:text";
export function run(text: string, n: uint32): uint32 | null { const at = text.at8(n); return at === null ? null : text.offset8(at); }