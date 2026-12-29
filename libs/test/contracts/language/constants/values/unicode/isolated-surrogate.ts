import { fromCode } from "common:text";
const result = fromCode(0xd800);
export function run(): string | null { return result; }