import { fromBytes } from "common:text";
const result = fromBytes([0xf4, 0x90, 0x80, 0x80]);
export function run(): string | null { return result; }