import { fromBytes } from "common:text";
const result = fromBytes([0xed, 0xa0, 0x80]);
export function run(): string | null { return result; }