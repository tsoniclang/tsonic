import { fromBytes } from "common:text";
const result = fromBytes([0xc0, 0x80]);
export function run(): string | null { return result; }