import { fromBytes } from "common:text";
const result = fromBytes([0xc3, 0x20]);
export function run(): string | null { return result; }