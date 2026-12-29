import { fromBytes } from "common:text";
const result = fromBytes([0xf8]);
export function run(): string | null { return result; }