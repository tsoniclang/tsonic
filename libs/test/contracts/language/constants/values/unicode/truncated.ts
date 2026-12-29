import { fromBytes } from "common:text";
const result = fromBytes([0xc3]);
export function run(): string | null { return result; }